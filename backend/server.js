/**
 * Mizan (ميزان) — Backend Proxy, Verification & Multi-Stage Retrieval Server
 *
 * Pipeline stages & sources:
 * 1. Local Verified Islamic Knowledge Store (Quran, Tafsir Al-Muyassar, cached verified fatwas/hadiths)
 * 2. IslamWeb (islamweb.net) — multi-query search + SSRF-safe extraction + multi-signal ranking
 * 3. Hadith Collections & Grading — verified reference lookup & grounded search
 * 4. Gemini with Google Search Grounding & Google CSE — domain-aware search + passage verification
 * 5. AlQuran Cloud / Quran Foundation — Quran verses, translations, and tafsir
 */

const express = require('express');
const cors = require('cors');
const cheerio = require('cheerio');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { createDatabase } = require('./db');
const rp = require('./retrieval-pipeline');

// Load server/.env if present (without overriding existing process.env)
try {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx > 0) {
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!(key in process.env)) {
          process.env[key] = val;
        }
      }
    }
  }
} catch {
  // Non-fatal if .env cannot be read
}

const app = express();
const PORT = process.env.PORT || 3000;
const store = createDatabase();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, '..')));

// =====================================================================
// Authentication & Session Helpers
// =====================================================================
const SESSION_COOKIE_NAME = 'miza_session';
const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60; // 30 days
const authRateBuckets = new Map();

function checkAuthRateLimit(req, res, next) {
  const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 30;
  const entry = authRateBuckets.get(ip) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  authRateBuckets.set(ip, entry);
  if (entry.count > maxAttempts) {
    return res.status(429).json({
      success: false,
      error: 'تم تجاوز الحد المسموح من المحاولات. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.'
    });
  }
  return next();
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  cookieHeader.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  });
  return cookies;
}

function extractSessionToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function setSessionCookie(req, res, token) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SEC}`
  ];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function requireAuth(req, res, next) {
  const token = extractSessionToken(req);
  if (!token) {
    return res.status(401).json({ success: false, error: 'يجب تسجيل الدخول أولاً.' });
  }
  const user = store.getSessionUser(token);
  if (!user) {
    return res.status(401).json({ success: false, error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.' });
  }
  req.user = user;
  req.sessionToken = token;
  return next();
}

const REQUEST_TIMEOUT = 10000;
const DEFAULT_MIN_RELEVANCE = rp.DEFAULT_MIN_RELEVANCE;
const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'ar,en-US;q=0.7,en;q=0.5',
};
const fetchWithTimeout = rp.fetchWithTimeout;

const askResponseCache = new Map();
const ASK_CACHE_TTL_MS = 10 * 60 * 1000;

// =====================================================================
// UNIFIED MULTI-STAGE RETRIEVAL ENDPOINT (/api/ask)
// =====================================================================
app.post('/api/ask', async (req, res) => {
  const { query, apiKey } = req.body || {};
  const cleanQuery = String(query || '').trim();
  if (cleanQuery.length < 2) {
    return res.status(400).json({
      success: false,
      verified: false,
      reason: 'query_too_short',
      answer: 'يرجى كتابة سؤالك ليتم البحث والتحقق في المصادر الإسلامية المعتمدة.'
    });
  }

  const normKey = rp.normalizeArabic(cleanQuery);
  const useServerKeyOnly = !apiKey;
  if (useServerKeyOnly) {
    const cached = askResponseCache.get(normKey);
    if (cached && Date.now() - cached.ts < ASK_CACHE_TTL_MS) {
      return res.json({ ...cached.data, fromCache: true });
    }
  }

  try {
    const result = await rp.executeRetrievalPipeline(cleanQuery, {
      store,
      geminiApiKey: apiKey || process.env.GEMINI_API_KEY || null,
      googleCseKey: process.env.GOOGLE_CSE_KEY || null,
      googleCseCx: process.env.GOOGLE_CSE_CX || null,
      minRelevance: DEFAULT_MIN_RELEVANCE
    });

    console.log(
      `[Mizan Retrieval] type=${result.analysis?.contentType} verified=${result.verified} status=${result.supportStatus} citations=${result.citations?.length || 0} latencyMs=${result.latencyMs}`
    );

    // Cache verified fatwas/hadiths in local SQLite knowledge store opportunistically
    if (result.verified && Array.isArray(result.verifiedItems) && result.verifiedItems.length > 0) {
      const toPersist = result.verifiedItems
        .filter(it => it.content && it.link && (it.relevanceScore || 0) >= 0.55)
        .slice(0, 3)
        .map(it => ({
          category: it.sourceType === 'hadith' ? 'hadith' : 'fatwa',
          title: it.title || cleanQuery,
          originalText: it.content,
          sourceName: it.publisher || it.source || 'مصدر إسلامي موثق',
          reference: it.fatwaId ? `فتوى رقم ${it.fatwaId} — ${it.title}` : (it.title || it.link),
          url: it.link,
          authenticityGrade: it.authenticityGrade || 'مادة مستخرجة ومُتحقق منها',
          reliabilityScore: Math.min(0.95, Math.max(0.8, it.relevanceScore || 0.85))
        }));
      if (toPersist.length > 0) {
        try {
          store.upsertKnowledgeBatch(toPersist);
          knowledgeQueryCache.clear();
        } catch {
          // Non-fatal cache write
        }
      }
    }

    if (useServerKeyOnly) {
      if (askResponseCache.size > 200) {
        askResponseCache.delete(askResponseCache.keys().next().value);
      }
      askResponseCache.set(normKey, { ts: Date.now(), data: result });
    }

    return res.json(result);
  } catch (err) {
    console.error('[Mizan /api/ask Error]', err.message);
    return res.status(500).json({
      success: false,
      verified: false,
      reason: 'internal_pipeline_error',
      citations: [],
      attemptedSources: []
    });
  }
});

// =====================================================================
// SOURCE 1: IslamWeb Search + Relevance Ranking + Full Content Extraction
// =====================================================================
app.get('/api/search/islamweb', async (req, res) => {
  const query = (req.query.q || '').trim();
  const minScore = req.query.minScore !== undefined ? parseFloat(req.query.minScore) : DEFAULT_MIN_RELEVANCE;

  if (query.length < 2) {
    return res.json({ success: false, source: 'islamweb', reason: 'query_too_short', results: [] });
  }

  try {
    const analysis = rp.understandQuestion(query);
    const out = await rp.searchIslamWebMultiQuery(analysis, minScore);
    return res.json({ ...out, query });
  } catch (err) {
    console.error('[IslamWeb Search Error]', err.message);
    return res.json({
      success: false,
      source: 'islamweb',
      reason: err.name === 'AbortError' ? 'timeout' : err.message,
      results: []
    });
  }
});

// =====================================================================
// Fetch & extract a single IslamWeb fatwa detail page (SSRF-protected)
// =====================================================================
app.get('/api/fetch/islamweb-fatwa', async (req, res) => {
  const fatwaUrl = req.query.url;
  if (!fatwaUrl) {
    return res.json({ success: false, reason: 'no_url' });
  }
  const urlCheck = await rp.validateExternalUrl(fatwaUrl, { allowUntrustedPublic: false });
  if (!urlCheck.valid) {
    return res.status(400).json({ success: false, reason: urlCheck.reason });
  }
  const extracted = await rp.extractIslamWebPage(urlCheck.url);
  return res.json({
    success: extracted.extractionStatus === 'extracted',
    ...extracted,
    url: extracted.finalUrl || urlCheck.url,
    source: 'إسلام ويب — IslamWeb'
  });
});

// =====================================================================
// SOURCE 2: Google Search (Custom Search API) + Content Extraction
// =====================================================================
app.get('/api/search/google', async (req, res) => {
  const query = (req.query.q || '').trim();
  const minScore = req.query.minScore !== undefined ? parseFloat(req.query.minScore) : DEFAULT_MIN_RELEVANCE;

  if (query.length < 2) {
    return res.json({ success: false, source: 'google', reason: 'query_too_short', results: [] });
  }

  const GOOGLE_CSE_KEY = process.env.GOOGLE_CSE_KEY;
  const GOOGLE_CSE_CX = process.env.GOOGLE_CSE_CX;

  if (!GOOGLE_CSE_KEY || !GOOGLE_CSE_CX) {
    return res.json({
      success: false,
      source: 'google',
      googleApiConfigured: false,
      reason: 'google_cse_not_configured',
      message: 'مفتاح Google Custom Search (GOOGLE_CSE_KEY و GOOGLE_CSE_CX) غير مُعد على السيرفر.',
      results: []
    });
  }

  const analysis = rp.understandQuestion(query);
  const out = await rp.searchGoogleCse(analysis, GOOGLE_CSE_KEY, GOOGLE_CSE_CX, minScore);
  return res.json({
    ...out,
    source: 'google',
    googleApiConfigured: true,
    query,
    count: out.results ? out.results.length : 0
  });
});

// =====================================================================
// SOURCE 3: Verified Quran & Tafsir (Local DB First + AlQuran Cloud)
// =====================================================================
app.get('/api/search/quran', async (req, res) => {
  const query = (req.query.q || '').trim();
  if (query.length < 2) {
    return res.json({ success: false, source: 'quran_foundation', reason: 'query_too_short', results: [] });
  }

  try {
    const analysis = rp.understandQuestion(query);
    const results = await rp.searchQuranEvidence(analysis, store);
    if (results.length > 0) {
      return res.json({
        success: true,
        source: 'quran_verified',
        query,
        count: results.length,
        results
      });
    }
    return res.json({
      success: false,
      source: 'quran_verified',
      reason: 'no_results',
      results: []
    });
  } catch (err) {
    console.error('[Quran Search Error]', err.message);
    return res.json({
      success: false,
      source: 'quran_verified',
      reason: err.name === 'AbortError' ? 'timeout' : err.message,
      results: []
    });
  }
});

// =====================================================================
// SOURCE 3B: Hadith Lookup & Verification
// =====================================================================
app.get('/api/search/hadith', async (req, res) => {
  const query = (req.query.q || '').trim();
  if (query.length < 2) {
    return res.json({ success: false, source: 'hadith', reason: 'query_too_short', results: [] });
  }

  try {
    const analysis = rp.understandQuestion(query);
    const results = [];
    if (analysis.hadithRef && analysis.hadithRef.hadithNumber) {
      const single = await rp.fetchSingleHadithFromCollection(
        analysis.hadithRef.collection,
        analysis.hadithRef.hadithNumber
      );
      if (single) results.push(single);
    }
    if (results.length === 0) {
      const localH = store.searchKnowledge({ query, category: 'hadith', limit: 5 });
      for (const h of localH) {
        results.push({
          title: h.title,
          collection: h.sourceName,
          text: h.originalText,
          content: h.originalText,
          authenticityGrade: h.authenticityGrade || 'غير محدد',
          link: h.url || '',
          relevanceScore: h.relevanceScore
        });
      }
    }
    return res.json({
      success: results.length > 0,
      source: 'hadith',
      query,
      count: results.length,
      results
    });
  } catch (err) {
    return res.json({ success: false, source: 'hadith', reason: err.message, results: [] });
  }
});

// =====================================================================
// SOURCE 4: Gemini AI (Verified Evidence Synthesis OR Google Search Grounding)
// =====================================================================
app.post('/api/gemini', async (req, res) => {
  const { query, apiKey, mode = 'grounded', evidence = [] } = req.body || {};
  const key = apiKey || process.env.GEMINI_API_KEY;

  if (!key) {
    return res.json({
      success: false,
      reason: 'no_api_key',
      message: 'مفتاح Gemini API غير مُعد.'
    });
  }

  if (!query || query.trim().length < 2) {
    return res.json({ success: false, reason: 'query_too_short' });
  }

  const analysis = rp.understandQuestion(query);

  if (mode === 'synthesize' && Array.isArray(evidence) && evidence.length > 0) {
    const synth = await rp.verifyAndSynthesizeWithGemini(analysis, evidence, key);
    if (!synth) {
      return res.json({
        success: false,
        reason: 'synthesis_failed',
        message: 'تعذر التحقق من الأدلة أو تلخيصها عبر Gemini.'
      });
    }
    if (synth.supportStatus === 'insufficient') {
      return res.json({
        success: false,
        reason: 'insufficient_evidence',
        supportStatus: 'insufficient',
        message: synth.limitations || 'المصادر المسترجعة لا تجيب عن السؤال بدقة كافية.'
      });
    }
    return res.json({
      success: true,
      source: 'gemini',
      mode,
      model: synth.model,
      supportStatus: synth.supportStatus,
      usedSourceIndices: synth.usedSourceIndices,
      directQuotes: synth.directQuotes,
      scholarlyDifferences: synth.scholarlyDifferences,
      limitations: synth.limitations,
      answer: synth.answerArabic,
      disclaimer: '💡 تم التحقق من الأدلة وتلخيص هذه الإجابة بواسطة الذكاء الاصطناعي استناداً حصراً إلى النصوص المستخرجة من المصادر المذكورة.'
    });
  }

  // Grounded Google Search mode (replaces ungrounded parametric fallback)
  const grounded = await rp.searchWithGeminiGoogleGrounding(analysis, key);
  if (grounded.success && grounded.sources && grounded.sources.length > 0) {
    return res.json({
      success: true,
      source: 'gemini_google_search',
      mode: 'grounded',
      model: grounded.model,
      answer: grounded.answer,
      sources: grounded.sources,
      webSearchQueries: grounded.webSearchQueries,
      groundingSupportsCount: grounded.groundingSupportsCount,
      disclaimer: '🔍 تم البحث عبر Google Search Grounding والتحقق من المصادر المرفقة أدناه.'
    });
  }

  return res.json({
    success: false,
    reason: grounded.reason || 'no_verified_sources',
    message: 'لم يتم العثور على مصادر موثوقة كافية عبر البحث للتحقق من إجابة هذا السؤال.'
  });
});

// =====================================================================
// SOURCE 5: Verified Islamic Educational Video Discovery & Filtering
// =====================================================================
const REJECTED_VIDEO_PATTERNS = [
  /\b(song|songs|music|lofi|hip\s*hop|rap|remix|official\s*video|m\/v|lyrics|karaoke|soundtrack|beats|dj)\b/i,
  /\b(nasheed|anasheed|vocals?\s*only|acapella)\b/i,
  /\b(gaming|gameplay|movie|film|comedy|prank|vlog|meme|rickroll|gangnam|despacito|trailer|fireplace)\b/i,
  /(أغنية|أغاني|موسيقى|نشيد|أناشيد|ريمكس|فيلم|مسلسل|كوميدي|ألعاب|مقالب|طرب|مهرجان)/i
];

const ISLAMIC_EDUCATIONAL_TOPICS = [
  /\b(allah|prophet|muhammad|quran|sunnah|hadith|fajr|prayer|salah|ramadan|taqwa|iman|faith|islamic|muslim|tafsir|seerah|companions|repentance|patience|gratitude|hereafter|paradise|hellfire|dhikr|supplication|dua|charity|zakah|fasting|family|brotherhood|masjid|mosque)\b/i,
  /(الله|الرسول|النبي|محمد|القرآن|السنة|الحديث|الفجر|الصلاة|رمضان|التقوى|الإيمان|تفسير|السيرة|الصحابة|التوبة|الصبر|الشكر|الآخرة|الجنة|الذكر|الدعاء|الصدقة|الزكاة|الصيام|بر الوالدين|الأخلاق)/i
];

function validateIslamicVideoCandidate(candidate, maxDuration = 180) {
  const reasons = [];
  if (!candidate || !candidate.title) {
    return { valid: false, reasons: ['missing_metadata'] };
  }

  const combinedText = `${candidate.title || ''} ${candidate.description || ''} ${candidate.publisher || ''} ${candidate.author || ''} ${(candidate.transcriptText || '').slice(0, 600)}`;

  for (const rx of REJECTED_VIDEO_PATTERNS) {
    if (rx.test(candidate.title) || rx.test(candidate.author || '') || rx.test(candidate.description || '')) {
      reasons.push(`rejected_content_pattern:${rx.source.slice(0, 40)}`);
      break;
    }
  }

  const dur = Number(candidate.durationSeconds);
  if (!dur || dur <= 0 || dur > maxDuration) {
    reasons.push(`invalid_duration:${dur || 'unknown'}_max_${maxDuration}`);
  }

  const hasTopic = ISLAMIC_EDUCATIONAL_TOPICS.some(rx => rx.test(combinedText));
  if (!hasTopic) {
    reasons.push('not_verified_islamic_educational_topic');
  }

  if (!candidate.transcriptText || candidate.transcriptText.trim().length < 200) {
    reasons.push('missing_or_insufficient_transcript');
  }

  if (!candidate.embedUrl && !candidate.ytId) {
    reasons.push('missing_embed_url');
  }

  return { valid: reasons.length === 0, reasons };
}

app.get('/api/videos/discover', async (req, res) => {
  const maxDuration = parseInt(req.query.maxDuration || '180', 10);
  const seriesSeeds = [
    'https://yaqeeninstitute.org/watch/series/iman-cave/brotherhood-in-ramadan-iman-cave',
    'https://yaqeeninstitute.org/watch/series/explained/should-muslims-celebrate-halloween-explained',
    'https://yaqeeninstitute.org/watch/series/snapshots-with-imam-tom-facchine/why-changing-it-from-within-might-change-you-instead-snapshots-with-imam-tom-facchine'
  ];

  const candidateUrls = new Set();
  for (const seed of seriesSeeds) {
    try {
      const r = await fetchWithTimeout(seed, { headers: BROWSER_HEADERS }, 9000);
      if (!r.ok) continue;
      const html = await r.text();
      const $ = cheerio.load(html);
      const nd = $('#__NEXT_DATA__').html();
      if (!nd) continue;
      const pp = JSON.parse(nd)?.props?.pageProps;
      if (pp && Array.isArray(pp.playlist)) {
        for (const item of pp.playlist) {
          if (item && item.articleLink) {
            candidateUrls.add('https://yaqeeninstitute.org' + item.articleLink);
          }
        }
      }
    } catch (err) {
      console.warn('[Video Discover Seed Error]', err.message);
    }
  }

  const accepted = [];
  const rejected = [];
  const seenYtIds = new Set();
  const urls = [...candidateUrls].slice(0, 15);

  const results = await Promise.allSettled(urls.map(async (u) => {
    const r = await fetchWithTimeout(u, { headers: BROWSER_HEADERS }, 9000);
    if (!r.ok) return { url: u, error: `HTTP_${r.status}` };
    const html = await r.text();
    const $ = cheerio.load(html);
    const nd = $('#__NEXT_DATA__').html();
    if (!nd) return { url: u, error: 'no_next_data' };
    const pp = JSON.parse(nd)?.props?.pageProps;
    const v = pp?.video;
    if (!v) return { url: u, error: 'no_video_object' };

    const ytMatch = (v.videoUrl || '').match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    const ytId = ytMatch ? ytMatch[1] : null;
    if (ytId && seenYtIds.has(ytId)) return { url: u, error: 'duplicate_youtube_id' };
    if (ytId) seenYtIds.add(ytId);

    // Verify embeddable via YouTube oEmbed
    let oembedAuthor = '';
    if (ytId) {
      const oe = await fetchWithTimeout(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${ytId}&format=json`, {}, 5000);
      if (!oe.ok) return { url: u, title: v.title, error: `oembed_http_${oe.status}` };
      const oeData = await oe.json();
      oembedAuthor = oeData.author_name || '';
    }

    const candidate = {
      id: `yaqeen_${v.id}`,
      title: v.title,
      description: pp.description || v.excerpt || '',
      publisher: 'Yaqeen Institute for Islamic Research',
      author: oembedAuthor,
      sourceUrl: u,
      ytId,
      embedUrl: ytId ? `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&enablejsapi=1&rel=0` : '',
      durationSeconds: v.durationSeconds || 0,
      transcriptSource: u,
      transcriptText: pp.transcriptText || '',
      transcriptSegments: pp.initialTranscriptSegments || []
    };

    const check = validateIslamicVideoCandidate(candidate, maxDuration);
    return { candidate, check };
  }));

  for (const resItem of results) {
    if (resItem.status !== 'fulfilled' || !resItem.value) continue;
    const val = resItem.value;
    if (val.error) {
      rejected.push({ url: val.url, title: val.title || '', reasons: [val.error] });
    } else if (val.check && val.check.valid) {
      accepted.push(val.candidate);
    } else if (val.check) {
      rejected.push({ id: val.candidate.id, title: val.candidate.title, reasons: val.check.reasons });
    }
  }

  return res.json({
    success: true,
    inspected: urls.length,
    acceptedCount: accepted.length,
    rejectedCount: rejected.length,
    maxDuration,
    accepted,
    rejected
  });
});

// =====================================================================
// Authentication & User Cloud Sync Endpoints
// =====================================================================
async function sendTransactionalEmail(toEmail, subject, html) {
  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.EMAIL_FROM || 'Mizan <onboarding@resend.dev>';
  if (resendKey) {
    const res = await fetchWithTimeout('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject,
        html
      })
    }, 10000);
    if (!res.ok) {
      throw new Error('تعذر إرسال البريد الإلكتروني عبر خدمة البريد. / Failed to send email via mail provider.');
    }
    return { sent: true, provider: 'resend' };
  }
  return { sent: false, provider: null };
}

async function sendVerificationEmail(toEmail, userName, verifyUrl) {
  return sendTransactionalEmail(
    toEmail,
    'تأكيد البريد الإلكتروني — Mizan (ميزان)',
    `<div dir="rtl" style="font-family:sans-serif;line-height:1.8">
      <h2>مرحباً ${userName}،</h2>
      <p>يرجى تأكيد بريدك الإلكتروني لتفعيل حسابك في <strong>Mizan (ميزان)</strong>:</p>
      <p><a href="${verifyUrl}" style="display:inline-block;padding:10px 20px;background:#f59e0b;color:#022c22;text-decoration:none;border-radius:8px;font-weight:bold">تأكيد البريد الإلكتروني / Verify Email</a></p>
      <p>ينتهي هذا الرابط خلال 24 ساعة. / This link expires in 24 hours.</p>
    </div>`
  );
}

app.post('/api/auth/register', checkAuthRateLimit, async (req, res) => {
  try {
    const { name, email, password, initialState } = req.body || {};
    const { user, verificationToken } = store.createUser({ name, email, password, initialState });
    const verifyUrl = `${getAppBaseUrl(req)}/api/auth/verify-email?token=${encodeURIComponent(verificationToken)}`;
    let emailStatus = { sent: false, provider: null };
    try {
      emailStatus = await sendVerificationEmail(user.email, user.name, verifyUrl);
    } catch (mailErr) {
      return res.status(201).json({
        success: true,
        requiresVerification: true,
        emailSent: false,
        user,
        message: 'تم إنشاء الحساب، ولكن تعذر إرسال بريد التحقق حالياً. / Account created, but verification email delivery failed.'
      });
    }

    return res.status(201).json({
      success: true,
      requiresVerification: true,
      emailSent: emailStatus.sent,
      user,
      message: emailStatus.sent
        ? 'تم إنشاء الحساب وإرسال رابط التحقق إلى بريدك الإلكتروني. يرجى تأكيد البريد قبل تسجيل الدخول. / Account created. Please check your email to verify your account before logging in.'
        : 'تم إنشاء الحساب، لكن خدمة إرسال البريد (RESEND_API_KEY) غير مفعلة على الخادم بعد. / Account created, but email delivery (RESEND_API_KEY) is not configured on the server yet.'
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      error: err.message || 'تعذر إنشاء الحساب. / Registration failed.'
    });
  }
});

app.get('/api/auth/verify-email', (req, res) => {
  try {
    const token = String(req.query.token || '').trim();
    const user = store.verifyEmailToken(token);
    const session = store.createSession(user.id, req.headers['user-agent'] || '');
    setSessionCookie(req, res, session.token);
    return res.redirect('/?verified=1');
  } catch (err) {
    return res.redirect('/?auth_error=' + encodeURIComponent(err.message || 'رابط التحقق غير صالح أو منتهي الصلاحية. / Invalid or expired verification link.'));
  }
});

app.post('/api/auth/resend-verification', checkAuthRateLimit, async (req, res) => {
  try {
    const { email } = req.body || {};
    const { user, verificationToken } = store.regenerateVerificationToken(email);
    const verifyUrl = `${getAppBaseUrl(req)}/api/auth/verify-email?token=${encodeURIComponent(verificationToken)}`;
    const emailStatus = await sendVerificationEmail(user.email, user.name, verifyUrl);
    return res.json({
      success: true,
      emailSent: emailStatus.sent,
      message: emailStatus.sent
        ? 'تم إعادة إرسال رابط التحقق إلى بريدك الإلكتروني. / Verification email resent.'
        : 'خدمة إرسال البريد (RESEND_API_KEY) غير مفعلة على الخادم. / Email delivery (RESEND_API_KEY) is not configured.'
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      error: err.message || 'تعذر إعادة إرسال رابط التحقق. / Could not resend verification email.'
    });
  }
});

app.post('/api/auth/forgot-password', checkAuthRateLimit, async (req, res) => {
  try {
    const { email } = req.body || {};
    const result = store.createPasswordResetToken(email);
    if (!result) {
      return res.json({
        success: true,
        emailSent: false,
        message: 'إذا كان البريد مسجلاً لدينا فسيتم إرسال رابط إعادة التعيين. / If this email is registered, a reset link will be sent.'
      });
    }
    const resetUrl = `${getAppBaseUrl(req)}/?reset_token=${encodeURIComponent(result.resetToken)}`;
    const emailStatus = await sendTransactionalEmail(
      result.user.email,
      'إعادة تعيين كلمة المرور — Mizan (ميزان)',
      `<div dir="rtl" style="font-family:sans-serif;line-height:1.8">
        <h2>مرحباً ${result.user.name}،</h2>
        <p>تلقينا طلباً لإعادة تعيين كلمة المرور الخاصة بحسابك في <strong>Mizan (ميزان)</strong>:</p>
        <p><a href="${resetUrl}" style="display:inline-block;padding:10px 20px;background:#f59e0b;color:#022c22;text-decoration:none;border-radius:8px;font-weight:bold">إعادة تعيين كلمة المرور / Reset Password</a></p>
        <p>ينتهي هذا الرابط خلال ساعة واحدة. / This link expires in 1 hour.</p>
      </div>`
    );
    return res.json({
      success: true,
      emailSent: emailStatus.sent,
      message: emailStatus.sent
        ? 'تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني. / Password reset link sent to your email.'
        : 'خدمة إرسال البريد (RESEND_API_KEY) غير مفعلة على الخادم. / Email delivery (RESEND_API_KEY) is not configured.'
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      error: err.message || 'تعذر معالجة طلب إعادة التعيين. / Could not process password reset.'
    });
  }
});

app.post('/api/auth/reset-password', checkAuthRateLimit, (req, res) => {
  try {
    const { token, newPassword } = req.body || {};
    store.resetPasswordWithToken(token, newPassword);
    return res.json({
      success: true,
      message: 'تم تغيير كلمة المرور بنجاح، يمكنك تسجيل الدخول الآن. / Password updated successfully. You can now log in.'
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      error: err.message || 'تعذر إعادة تعيين كلمة المرور. / Password reset failed.'
    });
  }
});

app.post('/api/auth/login', checkAuthRateLimit, (req, res) => {
  try {
    const { email, password } = req.body || {};
    const user = store.authenticateUser({ email, password });
    const session = store.createSession(user.id, req.headers['user-agent'] || '');
    const state = store.getUserState(user.id);
    const dbChat = store.getChatMessages(user.id);
    if (dbChat.length > 0) {
      state.activities = { ...(state.activities || {}), aiChatHistory: dbChat.map(m => ({ role: m.role, text: m.text })) };
    }
    setSessionCookie(req, res, session.token);
    return res.json({
      success: true,
      user,
      token: session.token,
      expiresAt: session.expiresAt,
      state
    });
  } catch (err) {
    return res.status(err.status || 401).json({
      success: false,
      code: err.code || undefined,
      error: err.message || 'فشل تسجيل الدخول. / Login failed.'
    });
  }
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractSessionToken(req);
  if (token) {
    store.deleteSession(token);
  }
  clearSessionCookie(res);
  return res.json({ success: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const state = store.getUserState(req.user.id);
  const dbChat = store.getChatMessages(req.user.id);
  if (dbChat.length > 0) {
    state.activities = { ...(state.activities || {}), aiChatHistory: dbChat.map(m => ({ role: m.role, text: m.text })) };
  }
  const linkedProviders = store.getOAuthProvidersForUser(req.user.id);
  return res.json({
    success: true,
    user: req.user,
    linkedProviders,
    state
  });
});

// =====================================================================
// Server-Side OAuth 2.0 / OIDC (Google & Microsoft Entra ID)
// =====================================================================
const oauthStates = new Map();
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

function getAppBaseUrl(req) {
  if (process.env.APP_BASE_URL) {
    return process.env.APP_BASE_URL.replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function createOAuthState(provider) {
  const now = Date.now();
  for (const [k, v] of oauthStates.entries()) {
    if (v.expiresAt <= now) oauthStates.delete(k);
  }
  const state = crypto.randomBytes(24).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  oauthStates.set(state, { provider, codeVerifier, expiresAt: now + OAUTH_STATE_TTL_MS });
  return { state, codeChallenge };
}

function consumeOAuthState(state, expectedProvider) {
  if (!state || typeof state !== 'string') return null;
  const entry = oauthStates.get(state);
  oauthStates.delete(state);
  if (!entry || entry.provider !== expectedProvider || entry.expiresAt <= Date.now()) {
    return null;
  }
  return entry;
}

function decodeJwtPayload(jwtToken) {
  if (!jwtToken || typeof jwtToken !== 'string') return null;
  const parts = jwtToken.split('.');
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

app.get('/api/auth/providers', (req, res) => {
  res.json({
    success: true,
    google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    microsoft: Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET)
  });
});

// --- Google OAuth 2.0 / OIDC ---
app.get('/api/auth/google', (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return res.redirect('/?auth_error=' + encodeURIComponent('تسجيل الدخول عبر Google غير مفعّل بعد على الخادم.'));
  }
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${getAppBaseUrl(req)}/api/auth/google/callback`;
  const { state, codeChallenge } = createOAuthState('google');
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    access_type: 'online',
    prompt: 'select_account'
  });
  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

app.get('/api/auth/google/callback', async (req, res) => {
  const { code, state, error } = req.query || {};
  if (error) {
    return res.redirect('/?auth_error=' + encodeURIComponent('تم إلغاء تسجيل الدخول عبر Google.'));
  }
  const stateEntry = consumeOAuthState(state, 'google');
  if (!stateEntry || !code) {
    return res.redirect('/?auth_error=' + encodeURIComponent('انتهت صلاحية جلسة التحقق من Google أو الطلب غير صالح.'));
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${getAppBaseUrl(req)}/api/auth/google/callback`;

  try {
    const tokenRes = await fetchWithTimeout('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code: String(code),
        code_verifier: stateEntry.codeVerifier,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri
      }).toString()
    }, 10000);

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error('فشل التحقق من رمز Google.');
    }

    const userInfoRes = await fetchWithTimeout('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    }, 10000);
    const profile = await userInfoRes.json();
    if (!userInfoRes.ok || !profile.sub) {
      throw new Error('تعذر جلب بيانات الحساب من Google.');
    }

    const user = store.findOrCreateOAuthUser({
      provider: 'google',
      providerUserId: profile.sub,
      email: profile.email,
      emailVerified: Boolean(profile.email_verified),
      name: profile.name || profile.given_name || ''
    });

    const session = store.createSession(user.id, req.headers['user-agent'] || '');
    setSessionCookie(req, res, session.token);
    return res.redirect('/?auth=success');
  } catch (err) {
    return res.redirect('/?auth_error=' + encodeURIComponent(err.message || 'فشل تسجيل الدخول عبر Google.'));
  }
});

// --- Microsoft Entra ID (OAuth 2.0 / OIDC) ---
app.get('/api/auth/microsoft', (req, res) => {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
  const tenantId = process.env.MICROSOFT_TENANT_ID || 'common';
  if (!clientId || !clientSecret) {
    return res.redirect('/?auth_error=' + encodeURIComponent('تسجيل الدخول عبر Microsoft غير مفعّل بعد على الخادم.'));
  }
  const redirectUri = process.env.MICROSOFT_REDIRECT_URI || `${getAppBaseUrl(req)}/api/auth/microsoft/callback`;
  const { state, codeChallenge } = createOAuthState('microsoft');
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    response_mode: 'query',
    scope: 'openid email profile User.Read',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account'
  });
  return res.redirect(`https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/authorize?${params.toString()}`);
});

app.get('/api/auth/microsoft/callback', async (req, res) => {
  const { code, state, error } = req.query || {};
  if (error) {
    return res.redirect('/?auth_error=' + encodeURIComponent('تم إلغاء تسجيل الدخول عبر Microsoft.'));
  }
  const stateEntry = consumeOAuthState(state, 'microsoft');
  if (!stateEntry || !code) {
    return res.redirect('/?auth_error=' + encodeURIComponent('انتهت صلاحية جلسة التحقق من Microsoft أو الطلب غير صالح.'));
  }

  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
  const tenantId = process.env.MICROSOFT_TENANT_ID || 'common';
  const redirectUri = process.env.MICROSOFT_REDIRECT_URI || `${getAppBaseUrl(req)}/api/auth/microsoft/callback`;

  try {
    const tokenRes = await fetchWithTimeout(`https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code: String(code),
        code_verifier: stateEntry.codeVerifier,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri
      }).toString()
    }, 10000);

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || (!tokenData.access_token && !tokenData.id_token)) {
      throw new Error('فشل التحقق من رمز Microsoft.');
    }

    const idClaims = decodeJwtPayload(tokenData.id_token) || {};
    let graphProfile = {};
    if (tokenData.access_token) {
      try {
        const gRes = await fetchWithTimeout('https://graph.microsoft.com/v1.0/me', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` }
        }, 8000);
        if (gRes.ok) graphProfile = await gRes.json();
      } catch {
        // Fallback to id_token claims
      }
    }

    const providerUserId = idClaims.oid || idClaims.sub || graphProfile.id;
    const email = idClaims.email || idClaims.preferred_username || graphProfile.mail || graphProfile.userPrincipalName;
    const name = idClaims.name || graphProfile.displayName || '';
    // Microsoft Entra ID / personal accounts issue verified email/UPN in id_token
    const emailVerified = Boolean(email && (idClaims.email_verified !== false));

    if (!providerUserId || !email) {
      throw new Error('تعذر جلب البريد الإلكتروني أو المعرف من Microsoft.');
    }

    const user = store.findOrCreateOAuthUser({
      provider: 'microsoft',
      providerUserId,
      email,
      emailVerified,
      name
    });

    const session = store.createSession(user.id, req.headers['user-agent'] || '');
    setSessionCookie(req, res, session.token);
    return res.redirect('/?auth=success');
  } catch (err) {
    return res.redirect('/?auth_error=' + encodeURIComponent(err.message || 'فشل تسجيل الدخول عبر Microsoft.'));
  }
});

app.put('/api/user/profile', requireAuth, (req, res) => {
  try {
    const { name, bio, avatarColor, currentPassword, newPassword } = req.body || {};
    const user = store.updateUserProfile(req.user.id, {
      name,
      bio,
      avatarColor,
      currentPassword,
      newPassword
    });
    return res.json({ success: true, user });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      error: err.message || 'تعذر تحديث الملف الشخصي.'
    });
  }
});

app.get('/api/user/state', requireAuth, (req, res) => {
  const state = store.getUserState(req.user.id);
  const dbChat = store.getChatMessages(req.user.id);
  if (dbChat.length > 0) {
    state.activities = { ...(state.activities || {}), aiChatHistory: dbChat.map(m => ({ role: m.role, text: m.text })) };
  }
  return res.json({
    success: true,
    userId: req.user.id,
    state
  });
});

app.put('/api/user/state', requireAuth, (req, res) => {
  try {
    const { preferences, progress, activities, replace } = req.body || {};
    const state = store.saveUserState(req.user.id, {
      preferences,
      progress,
      activities,
      replace: Boolean(replace)
    });
    if (activities && Array.isArray(activities.aiChatHistory)) {
      store.replaceChatMessages(req.user.id, activities.aiChatHistory);
    }
    return res.json({
      success: true,
      userId: req.user.id,
      state
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      error: err.message || 'تعذر حفظ البيانات السحابية.'
    });
  }
});

app.get('/api/user/chat', requireAuth, (req, res) => {
  const messages = store.getChatMessages(req.user.id);
  return res.json({
    success: true,
    userId: req.user.id,
    messages
  });
});

app.put('/api/user/chat', requireAuth, (req, res) => {
  try {
    const { messages } = req.body || {};
    if (!Array.isArray(messages)) {
      return res.status(400).json({ success: false, error: 'صيغة المحادثات غير صالحة. / Invalid messages payload.' });
    }
    const saved = store.replaceChatMessages(req.user.id, messages);
    const currentState = store.getUserState(req.user.id);
    store.saveUserState(req.user.id, {
      activities: { ...(currentState.activities || {}), aiChatHistory: saved.map(m => ({ role: m.role, text: m.text })) }
    });
    return res.json({
      success: true,
      userId: req.user.id,
      messages: saved
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      error: err.message || 'تعذر حفظ سجل المحادثات. / Could not save chat history.'
    });
  }
});

// =====================================================================
// Islamic Knowledge Library Search, Stats & Verified Caching
// =====================================================================
const knowledgeQueryCache = new Map();
const KNOWLEDGE_CACHE_TTL_MS = 5 * 60 * 1000;

app.get('/api/knowledge/stats', (req, res) => {
  try {
    const stats = store.getKnowledgeStats();
    return res.json({ success: true, ...stats });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'تعذر قراءة إحصائيات المكتبة الإسلامية.' });
  }
});

app.get('/api/knowledge/search', (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const category = String(req.query.category || 'all').trim();
    const limit = Math.min(20, Math.max(1, parseInt(req.query.limit || '6', 10) || 6));

    if (!q) {
      return res.status(400).json({ success: false, error: 'يرجى إدخال نص البحث.' });
    }

    const cacheKey = `${category}::${limit}::${q}`;
    const cached = knowledgeQueryCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < KNOWLEDGE_CACHE_TTL_MS) {
      return res.json({ ...cached.data, cached: true });
    }

    const results = store.searchKnowledge({ query: q, category, limit });
    const payload = {
      success: true,
      query: q,
      category,
      count: results.length,
      results
    };

    if (knowledgeQueryCache.size > 300) {
      const firstKey = knowledgeQueryCache.keys().next().value;
      knowledgeQueryCache.delete(firstKey);
    }
    knowledgeQueryCache.set(cacheKey, { ts: Date.now(), data: payload });

    return res.json(payload);
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'حدث خطأ أثناء البحث في قاعدة المعرفة المحلية.',
      results: []
    });
  }
});

app.post('/api/knowledge/save-verified', (req, res) => {
  try {
    const { items } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'لا توجد عناصر صالحة للحفظ.' });
    }
    const safeItems = items
      .filter(it => it && it.title && it.originalText && it.sourceName && it.reference && it.url)
      .slice(0, 10)
      .map(it => ({ ...it, isVerified: true }));

    const result = store.upsertKnowledgeBatch(safeItems);
    knowledgeQueryCache.clear();
    return res.json({ success: true, ...result });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'تعذر حفظ المحتوى الموثق.' });
  }
});

app.post('/api/vision/verify-prayer-rug', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      success: false,
      verified: false,
      error: 'خدمة التحقق البصري غير مفعّلة: يرجى ضبط GEMINI_API_KEY في متغيرات البيئة على الخادم.'
    });
  }

  const { imageDataUrl } = req.body || {};
  const match = typeof imageDataUrl === 'string' && imageDataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i);
  if (!match) {
    return res.status(400).json({
      success: false,
      verified: false,
      error: 'صيغة الصورة غير صالحة.'
    });
  }

  try {
    const mimeType = match[1];
    const base64Data = match[2];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const payload = {
      contents: [{
        parts: [
          {
            text: 'Inspect this image carefully. Does it clearly show a real Islamic prayer rug / prayer mat (سجادة صلاة)? Reply ONLY with valid JSON: {"isPrayerRug": true|false, "confidence": 0.0-1.0, "reasonArabic": "سبب مختصر بالعربية"}'
          },
          { inlineData: { mimeType, data: base64Data } }
        ]
      }],
      generationConfig: { temperature: 0.1 }
    };

    const gRes = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, 15000);
    const gJson = await gRes.json();
    const rawText = gJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return res.json({ success: true, verified: false, confidence: 0, reason: 'تعذر تحليل الصورة بوضوح، يرجى المحاولة مرة أخرى.' });
    }
    const parsed = JSON.parse(jsonMatch[0]);
    const isRug = Boolean(parsed.isPrayerRug) && Number(parsed.confidence || 0) >= 0.65;
    return res.json({
      success: true,
      verified: isRug,
      confidence: Number(parsed.confidence || 0),
      reason: parsed.reasonArabic || (isRug ? 'تم التعرف على سجادة الصلاة بنجاح.' : 'لم يتم التعرف على سجادة صلاة في الصورة.')
    });
  } catch (err) {
    return res.status(502).json({
      success: false,
      verified: false,
      error: 'تعذر الاتصال بنموذج الرؤية الحاسوبية، يرجى المحاولة مجدداً.'
    });
  }
});
// =====================================================================

// Home route
// =====================================================================

app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Welcome to Mizan Quran AI',
    status: 'Server is running',
    health: '/api/health'
  });
});
// =====================================================================
// Health check
// =====================================================================
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Mizan (ميزان) Server',
    timestamp: new Date().toISOString(),
    minRelevanceThreshold: DEFAULT_MIN_RELEVANCE,
    primarySearchOrder: ['google_grounding', 'google_cse_legacy', 'islamweb', 'hadith_and_local_cache', 'quran_verified'],
    googleCseConfigured: Boolean(process.env.GOOGLE_CSE_KEY && process.env.GOOGLE_CSE_CX),
    googleCseStatus: 'legacy_closed_to_new_customers_sunsets_2027_01_01',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    googleSearchGroundingAvailable: Boolean(process.env.GEMINI_API_KEY),
    databaseConnected: true,
    sources: ['google_grounding', 'google_cse', 'islamweb', 'hadith', 'local_knowledge', 'quran_verified']
  });
});

// Export helpers for unit testing without starting listener when required
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n🕌 Mizan (ميزان) Server running on http://localhost:${PORT}`);
  });
}

module.exports = {
  app,
  store,
  normalizeArabic: rp.normalizeArabic,
  tokenizeArabic: rp.tokenizeArabic,
  scoreRelevance: rp.scoreRelevance,
  scoreCandidateMultiSignal: rp.scoreCandidateMultiSignal,
  understandQuestion: rp.understandQuestion,
  isGenericIslamWebPage: rp.isGenericIslamWebPage,
  buildCleanSearchQuery: rp.buildCleanSearchQuery,
  resolveKnownVerseReference: rp.resolveKnownVerseReference,
  extractIslamWebPage: rp.extractIslamWebPage,
  validateExternalUrl: rp.validateExternalUrl,
  executeRetrievalPipeline: rp.executeRetrievalPipeline,
  validateIslamicVideoCandidate
};
