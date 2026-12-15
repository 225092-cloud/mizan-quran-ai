/**
 * Mizan Quran AI — Backend Proxy & Content Extraction Server
 *
 * Retrieval priority:
 * 1. IslamWeb (islamweb.net) — real websearch + full fatwa page extraction + relevance ranking
 * 2. Google Search (Custom Search API, if configured) — trusted Islamic sites + page extraction
 * 3. Quran Foundation (api.quran.com) & AlQuran Cloud — Quran verses, translations, and tafsir
 * 4. Google Gemini AI — evidence summarization or final fallback
 */

const express = require('express');
const cors = require('cors');
const cheerio = require('cheerio');
const fetch = require('node-fetch');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { createDatabase } = require('./db');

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
const DEFAULT_MIN_RELEVANCE = parseFloat(process.env.RELEVANCE_THRESHOLD || '0.25');

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'ar,en-US;q=0.7,en;q=0.5',
};

// =====================================================================
// Helper: Fetch with timeout and redirect handling
// =====================================================================
async function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      ...options,
      signal: controller.signal
    });
    clearTimeout(timeout);
    return res;
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

// =====================================================================
// Helper: Arabic Normalization, Tokenization & Semantic Expansion
// =====================================================================
function normalizeArabic(text) {
  if (!text) return '';
  return text
    .toString()
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '') // remove tashkeel
    .replace(/[\u0640ـ]/g, '')             // remove tatweel
    .replace(/[أإآٱ]/g, 'ا')              // unify alef
    .replace(/ة/g, 'ه')                   // teh marbuta -> heh
    .replace(/[ىي]/g, 'ي')               // yaa / alef maksura
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[؟?.,!،:؛"«»()\[\]{}*\-_\/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const ARABIC_STOPWORDS = new Set([
  'ما', 'ماذا', 'من', 'في', 'على', 'عن', 'الى', 'الي', 'هل', 'كيف', 'كم', 'متى', 'اين', 'لماذا',
  'هو', 'هي', 'هم', 'هن', 'انا', 'نحن', 'انت', 'انتم', 'هذا', 'هذه', 'ذلك', 'تلك', 'التي', 'الذي',
  'الذين', 'و', 'او', 'ثم', 'ف', 'ب', 'ل', 'ك', 'مع', 'ذكر', 'الدليل', 'المصدر', 'والمصدر',
  'والدليل', 'حكم', 'يجوز', 'الاسلام', 'شرعا', 'تحسب', 'يحسب', 'تفسير', 'معنى', 'قوله', 'تعالى',
  'ايه', 'سوره', 'سؤال', 'جواب', 'ارجو', 'افيدونا', 'جزاكم', 'الله', 'خيرا', 'ان', 'كان', 'يكون'
]);

function stemArabicToken(token) {
  let t = token;
  if (t.length > 4 && t.startsWith('ال')) t = t.slice(2);
  if (t.length > 4 && (t.startsWith('وال') || t.startsWith('بال') || t.startsWith('لال') || t.startsWith('كال'))) {
    t = t.slice(3);
  }
  if (t.length > 4 && (t.startsWith('و') || t.startsWith('ب') || t.startsWith('ل') || t.startsWith('ف'))) {
    // Only strip single-letter prefix if word remains >= 3 chars
    const stripped = t.slice(1);
    if (stripped.length >= 3) t = stripped;
  }
  if (t.length > 4 && (t.endsWith('ه') || t.endsWith('ها') || t.endsWith('هم') || t.endsWith('ات') || t.endsWith('ين') || t.endsWith('ون'))) {
    t = t.replace(/(ها|هم|ات|ين|ون|ه)$/, '');
  }
  return t;
}

function tokenizeArabic(text, keepStopwords = false) {
  const norm = normalizeArabic(text);
  if (!norm) return [];
  const rawTokens = norm.split(' ').filter(t => t.length >= 2);
  if (keepStopwords) return rawTokens;
  return rawTokens.filter(t => !ARABIC_STOPWORDS.has(t));
}

// Domain synonym clusters to bridge user phrasing with classical Islamic phrasing
const SYNONYM_CLUSTERS = [
  ['فجر', 'صبح', 'صلاه الفجر', 'صلاه الصبح'],
  ['تاخير', 'تاجيل', 'اخراج', 'اضاعه', 'فوات', 'تفوته', 'النوم عن'],
  ['زكاه', 'تزكيه', 'نصاب', 'حول', 'ربع العشر'],
  ['مدخر', 'ادخار', 'مدخرات', 'مال', 'نقود', 'اموال', 'رصيد', 'راتب', 'مبلغ'],
  ['كرسي', 'ايه الكرسي', 'الحي القيوم', 'البقره 255'],
  ['طلاق', 'تطليق', 'مطلقه', 'عده'],
  ['ربا', 'فوائد', 'فائده', 'بنك', 'قرض'],
  ['صيام', 'صوم', 'رمضان', 'افطار', 'مفطرات'],
  ['طهاره', 'وضوء', 'غسل', 'جنابه', 'نجاسه'],
  ['عمله', 'عملات', 'رقميه', 'بيتكوين', 'كريبتو', 'تداول'],
];

function expandTokensWithSynonyms(tokens) {
  const expanded = new Set(tokens);
  const stemmed = tokens.map(stemArabicToken);
  stemmed.forEach(s => expanded.add(s));

  const joined = tokens.join(' ');
  for (const cluster of SYNONYM_CLUSTERS) {
    const normCluster = cluster.map(c => normalizeArabic(c));
    const hasMatch = normCluster.some(term =>
      expanded.has(term) || stemmed.includes(stemArabicToken(term)) || joined.includes(term)
    );
    if (hasMatch) {
      normCluster.forEach(term => {
        term.split(' ').forEach(w => {
          if (w.length >= 2) {
            expanded.add(w);
            expanded.add(stemArabicToken(w));
          }
        });
      });
    }
  }
  return Array.from(expanded);
}

/**
 * Computes semantic & keyword relevance score in [0, 1]
 */
function scoreRelevance(query, title, snippet = '', body = '') {
  const coreTokens = tokenizeArabic(query, false);
  const queryTokens = coreTokens.length > 0 ? coreTokens : tokenizeArabic(query, true);
  if (queryTokens.length === 0) return 0;

  const expandedQueryTokens = expandTokensWithSynonyms(queryTokens);
  const normTitle = normalizeArabic(title);
  const normSnippet = normalizeArabic(snippet);
  const normBody = normalizeArabic(body);

  const titleWords = new Set(tokenizeArabic(title, true).flatMap(w => [w, stemArabicToken(w)]));
  const snippetWords = new Set(tokenizeArabic(snippet, true).flatMap(w => [w, stemArabicToken(w)]));
  const bodyWords = new Set(tokenizeArabic(body, true).flatMap(w => [w, stemArabicToken(w)]));

  // 1. Core query token coverage (most important: how many of the user's actual concepts appear)
  let coreHits = 0;
  let titleHits = 0;
  for (const qt of queryTokens) {
    const qStem = stemArabicToken(qt);
    const inTitle = titleWords.has(qt) || titleWords.has(qStem) || normTitle.includes(qt);
    const inSnippet = snippetWords.has(qt) || snippetWords.has(qStem) || normSnippet.includes(qt);
    const inBody = bodyWords.has(qt) || bodyWords.has(qStem) || normBody.includes(qt);

    if (inTitle) titleHits += 1;
    if (inTitle || inSnippet || inBody) coreHits += 1;
  }

  const coreCoverage = coreHits / queryTokens.length;
  const titleCoverage = titleHits / queryTokens.length;

  // 2. Synonym / expanded coverage bonus
  let synHits = 0;
  for (const st of expandedQueryTokens) {
    if (titleWords.has(st) || snippetWords.has(st) || bodyWords.has(st)) {
      synHits += 1;
    }
  }
  const synCoverage = expandedQueryTokens.length > 0 ? Math.min(1, synHits / Math.max(queryTokens.length, 2)) : 0;

  // 3. Exact phrase / bigram bonus
  let phraseBonus = 0;
  const normQueryCore = queryTokens.join(' ');
  if (normQueryCore.length >= 5 && (normTitle.includes(normQueryCore) || normSnippet.includes(normQueryCore))) {
    phraseBonus = 0.2;
  } else if (queryTokens.length >= 2) {
    for (let i = 0; i < queryTokens.length - 1; i++) {
      const bigram = `${queryTokens[i]} ${queryTokens[i + 1]}`;
      if (normTitle.includes(bigram) || normBody.includes(bigram)) {
        phraseBonus = 0.12;
        break;
      }
    }
  }

  // Weighted final score
  const score = Math.min(
    1,
    coreCoverage * 0.50 +
    titleCoverage * 0.30 +
    synCoverage * 0.15 +
    phraseBonus
  );

  return Math.round(score * 1000) / 1000;
}

/**
 * Checks if URL is a generic non-answer page (live fatwa, about page, index, category)
 */
function isGenericIslamWebPage(url, title = '') {
  const lowerUrl = (url || '').toLowerCase();
  const normTitle = normalizeArabic(title);

  if (
    lowerUrl.includes('livefatwa') ||
    lowerUrl.includes('aboutus') ||
    lowerUrl.includes('page=websearch') ||
    lowerUrl.includes('page=fatwaadvancedsearch') ||
    lowerUrl.includes('page=searchpage') ||
    lowerUrl.includes('javascript:') ||
    lowerUrl.includes('#')
  ) {
    return true;
  }

  // Must be a specific numbered fatwa or article (/ar/fatwa/<id> or /ar/article/<id>)
  const isNumberedEntry = /\/ar\/(fatwa|article)\/\d+/i.test(lowerUrl);
  if (!isNumberedEntry) return true;

  // Exclude privacy/terms pages
  if (normTitle.includes('وثيقه الخصوصيه') || normTitle.includes('اتفاقيه الخدمه') || normTitle.includes('من نحن')) {
    return true;
  }

  return false;
}

/**
 * Builds a concise Arabic search query for IslamWeb when the full sentence has noise words
 */
function buildCleanSearchQuery(rawQuery) {
  const tokens = tokenizeArabic(rawQuery, false);
  if (tokens.length === 0) return rawQuery.trim();
  return tokens.slice(0, 6).join(' ');
}

// =====================================================================
// Helper: Extract actual readable content from an IslamWeb Fatwa/Article page
// =====================================================================
async function extractIslamWebPage(url) {
  try {
    const response = await fetchWithTimeout(url, { headers: BROWSER_HEADERS }, 9000);
    if (!response.ok) {
      return {
        extractionStatus: 'failed',
        extractionError: `HTTP ${response.status}`,
        finalUrl: response.url || url
      };
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    // Remove noise elements
    $('script, style, noscript, iframe, nav, header, footer, .ads, .ad, .advertisement, .share-buttons, .social-share, .breadcrumb, .related-fatwas, .sidebar').remove();

    const idMatch = (response.url || url).match(/\/ar\/(?:fatwa|article)\/(\d+)/i);
    const fatwaId = idMatch ? idMatch[1] : null;

    // Extract title
    let title = $('.item-fatwa h2, .item-fatwa h3, .fatwaTitle, h2.title, meta[property="og:title"]').first().text().trim();
    if (!title) {
      title = $('meta[property="og:title"]').attr('content') || $('title').text() || '';
    }
    title = title.replace(/\s*-\s*إسلام ويب.*$/i, '').replace(/\s+/g, ' ').trim();

    // Extract Question & Answer from [itemprop="text"] (verified IslamWeb schema structure)
    const textBlocks = [];
    $('[itemprop="text"]').each((i, el) => {
      const txt = $(el).text().replace(/\s+/g, ' ').trim();
      if (txt.length > 15) textBlocks.push(txt);
    });

    let question = '';
    let content = '';

    if (textBlocks.length >= 2) {
      question = textBlocks[0];
      content = textBlocks.slice(1).join('\n\n');
    } else if (textBlocks.length === 1) {
      content = textBlocks[0];
    } else {
      // Article or alternative layout fallback
      const articleBody = $('.article-body, .mainitem, article, #FatwaContent, .ContentInner').first().text().replace(/\s+/g, ' ').trim();
      content = articleBody;
    }

    if (!content || content.length < 40) {
      return {
        extractionStatus: 'failed',
        extractionError: 'empty_or_unreadable_content',
        finalUrl: response.url || url,
        title
      };
    }

    return {
      extractionStatus: 'extracted',
      fatwaId,
      finalUrl: response.url || url,
      title,
      question,
      content: content.slice(0, 3500)
    };
  } catch (err) {
    return {
      extractionStatus: 'failed',
      extractionError: err.name === 'AbortError' ? 'timeout' : err.message,
      finalUrl: url
    };
  }
}

// =====================================================================
// Helper: Extract readable content from other trusted Islamic sites
// =====================================================================
async function extractGenericIslamicPage(url) {
  try {
    const response = await fetchWithTimeout(url, { headers: BROWSER_HEADERS }, 9000);
    if (!response.ok) {
      return { extractionStatus: 'failed', extractionError: `HTTP ${response.status}`, finalUrl: response.url || url };
    }
    const html = await response.text();
    const $ = cheerio.load(html);
    $('script, style, noscript, iframe, nav, header, footer, aside, .ads, .sidebar, .breadcrumb').remove();

    const title = ($('h1').first().text() || $('meta[property="og:title"]').attr('content') || $('title').text() || '').replace(/\s+/g, ' ').trim();
    const selectors = [
      '.post-body', '.single_fatwa__answer', '.fatwa-answer', '.article-content',
      '[itemprop="text"]', 'article', 'main', '.content'
    ];
    let content = '';
    for (const sel of selectors) {
      const txt = $(sel).text().replace(/\s+/g, ' ').trim();
      if (txt.length > 80) {
        content = txt;
        break;
      }
    }

    if (!content || content.length < 50) {
      return { extractionStatus: 'failed', extractionError: 'empty_content', finalUrl: response.url || url, title };
    }

    return {
      extractionStatus: 'extracted',
      finalUrl: response.url || url,
      title,
      content: content.slice(0, 3000)
    };
  } catch (err) {
    return {
      extractionStatus: 'failed',
      extractionError: err.name === 'AbortError' ? 'timeout' : err.message,
      finalUrl: url
    };
  }
}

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
    const cleanQuery = buildCleanSearchQuery(query);
    const queriesToTry = [query];
    if (cleanQuery && normalizeArabic(cleanQuery) !== normalizeArabic(query)) {
      queriesToTry.push(cleanQuery);
    }

    let rawCandidates = [];
    let usedSearchUrl = '';

    for (const qText of queriesToTry) {
      const searchUrl = `https://www.islamweb.net/ar/fatwa/?page=websearch&stxt=${encodeURIComponent(qText)}`;
      usedSearchUrl = searchUrl;

      const response = await fetchWithTimeout(searchUrl, { headers: BROWSER_HEADERS }, 10000);
      if (!response.ok) continue;

      const html = await response.text();
      const $ = cheerio.load(html);

      const seenUrls = new Set();
      $('div.global-searchresult ul.search-results li').each((i, el) => {
        const $el = $(el);
        const a = $el.find('h5 a, a').first();
        const title = a.text().replace(/\s+/g, ' ').trim();
        const href = a.attr('href');
        if (!title || !href) return;

        const fullLink = href.startsWith('http')
          ? href
          : `https://www.islamweb.net${href.startsWith('/') ? '' : '/'}${href}`;

        if (isGenericIslamWebPage(fullLink, title)) return;

        // Deduplicate by fatwa ID or URL
        const idMatch = fullLink.match(/\/ar\/(?:fatwa|article)\/(\d+)/i);
        const dedupeKey = idMatch ? idMatch[1] : fullLink;
        if (seenUrls.has(dedupeKey)) return;
        seenUrls.add(dedupeKey);

        // Extract snippet from li (remove title & category breadcrumb noise)
        let liText = $el.text().replace(/\s+/g, ' ').trim();
        liText = liText.replace(title, '').trim();

        const initialScore = scoreRelevance(query, title, liText);
        rawCandidates.push({
          fatwaId: idMatch ? idMatch[1] : null,
          title,
          snippet: liText.slice(0, 400),
          link: fullLink,
          initialScore
        });
      });

      if (rawCandidates.length > 0) break;
    }

    if (rawCandidates.length === 0) {
      return res.json({
        success: false,
        source: 'islamweb',
        query,
        searchUrl: usedSearchUrl,
        reason: 'no_search_results',
        results: []
      });
    }

    // Sort by initial relevance score descending
    rawCandidates.sort((a, b) => b.initialScore - a.initialScore);

    // Filter out clearly irrelevant candidates before fetching pages
    const relevantCandidates = rawCandidates.filter(c => c.initialScore >= minScore);

    if (relevantCandidates.length === 0) {
      return res.json({
        success: false,
        source: 'islamweb',
        query,
        searchUrl: usedSearchUrl,
        reason: 'below_relevance_threshold',
        minScore,
        totalFound: rawCandidates.length,
        results: []
      });
    }

    // Open and extract actual content from top 3 relevant pages in parallel
    const topToFetch = relevantCandidates.slice(0, 3);
    const extractedPages = await Promise.all(
      topToFetch.map(async (candidate) => {
        const extracted = await extractIslamWebPage(candidate.link);
        const finalScore = extracted.extractionStatus === 'extracted'
          ? scoreRelevance(query, extracted.title || candidate.title, candidate.snippet, `${extracted.question || ''} ${extracted.content || ''}`)
          : candidate.initialScore;

        return {
          fatwaId: extracted.fatwaId || candidate.fatwaId,
          title: extracted.title || candidate.title,
          question: extracted.question || '',
          snippet: candidate.snippet,
          content: extracted.content || '',
          link: extracted.finalUrl || candidate.link,
          relevanceScore: finalScore,
          extractionStatus: extracted.extractionStatus,
          extractionError: extracted.extractionError || null,
          source: 'إسلام ويب — IslamWeb'
        };
      })
    );

    // Keep only results that actually extracted content AND meet relevance threshold
    const verifiedResults = extractedPages
      .filter(r => r.extractionStatus === 'extracted' && r.content.length >= 40 && r.relevanceScore >= minScore)
      .sort((a, b) => b.relevanceScore - a.relevanceScore);

    const failedExtractions = extractedPages
      .filter(r => r.extractionStatus !== 'extracted')
      .map(r => ({ link: r.link, error: r.extractionError }));

    if (verifiedResults.length === 0) {
      return res.json({
        success: false,
        source: 'islamweb',
        query,
        searchUrl: usedSearchUrl,
        reason: failedExtractions.length > 0 ? 'extraction_failed_or_irrelevant' : 'no_relevant_content',
        failedExtractions,
        results: []
      });
    }

    return res.json({
      success: true,
      source: 'islamweb',
      query,
      searchUrl: usedSearchUrl,
      minScore,
      count: verifiedResults.length,
      failedExtractions,
      results: verifiedResults
    });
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
// Fetch & extract a single IslamWeb fatwa detail page
// =====================================================================
app.get('/api/fetch/islamweb-fatwa', async (req, res) => {
  const fatwaUrl = req.query.url;
  if (!fatwaUrl) {
    return res.json({ success: false, reason: 'no_url' });
  }
  const extracted = await extractIslamWebPage(fatwaUrl);
  return res.json({
    success: extracted.extractionStatus === 'extracted',
    ...extracted,
    url: extracted.finalUrl || fatwaUrl,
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

  try {
    const islamicQuery = `${query} (site:islamweb.net OR site:islamqa.info OR site:binbaz.org.sa OR site:dar-alifta.org OR site:dorar.net)`;
    const googleUrl = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(GOOGLE_CSE_KEY)}&cx=${encodeURIComponent(GOOGLE_CSE_CX)}&q=${encodeURIComponent(islamicQuery)}&num=5&lr=lang_ar`;

    const response = await fetchWithTimeout(googleUrl, { headers: { 'Accept': 'application/json' } }, 10000);
    if (!response.ok) {
      return res.json({
        success: false,
        source: 'google',
        googleApiConfigured: true,
        reason: `google_http_${response.status}`,
        results: []
      });
    }

    const data = await response.json();
    const items = Array.isArray(data.items) ? data.items : [];
    if (items.length === 0) {
      return res.json({
        success: false,
        source: 'google',
        googleApiConfigured: true,
        reason: 'no_google_results',
        results: []
      });
    }

    // Score & deduplicate
    const seen = new Set();
    const candidates = [];
    for (const item of items) {
      if (!item.link || seen.has(item.link)) continue;
      seen.add(item.link);
      const initialScore = scoreRelevance(query, item.title || '', item.snippet || '');
      if (initialScore >= minScore) {
        candidates.push({
          title: item.title || '',
          snippet: item.snippet || '',
          link: item.link,
          initialScore
        });
      }
    }

    candidates.sort((a, b) => b.initialScore - a.initialScore);
    const topCandidates = candidates.slice(0, 3);

    const extracted = await Promise.all(
      topCandidates.map(async (c) => {
        const page = c.link.includes('islamweb.net')
          ? await extractIslamWebPage(c.link)
          : await extractGenericIslamicPage(c.link);

        const finalScore = page.extractionStatus === 'extracted'
          ? scoreRelevance(query, page.title || c.title, c.snippet, page.content || '')
          : c.initialScore;

        return {
          title: page.title || c.title,
          snippet: c.snippet,
          content: page.content || '',
          link: page.finalUrl || c.link,
          relevanceScore: finalScore,
          extractionStatus: page.extractionStatus,
          extractionError: page.extractionError || null,
          source: 'Google Search — مصادر إسلامية موثوقة'
        };
      })
    );

    const verified = extracted
      .filter(r => r.extractionStatus === 'extracted' && r.relevanceScore >= minScore)
      .sort((a, b) => b.relevanceScore - a.relevanceScore);

    if (verified.length === 0) {
      return res.json({
        success: false,
        source: 'google',
        googleApiConfigured: true,
        reason: 'no_relevant_extracted_results',
        results: []
      });
    }

    return res.json({
      success: true,
      source: 'google',
      googleApiConfigured: true,
      query,
      count: verified.length,
      results: verified
    });
  } catch (err) {
    console.error('[Google Search Error]', err.message);
    return res.json({
      success: false,
      source: 'google',
      googleApiConfigured: true,
      reason: err.name === 'AbortError' ? 'timeout' : err.message,
      results: []
    });
  }
});

// =====================================================================
// SOURCE 3: Quran Foundation (api.quran.com) + AlQuran Cloud (Tafsir & Verses)
// =====================================================================
function resolveKnownVerseReference(query) {
  const norm = normalizeArabic(query);

  // Explicit surah:ayah format (e.g. 2:255)
  const keyMatch = query.match(/\b(\d{1,3}):(\d{1,3})\b/);
  if (keyMatch) {
    return { verseKey: `${keyMatch[1]}:${keyMatch[2]}`, label: `الآية ${keyMatch[1]}:${keyMatch[2]}` };
  }

  // Famous named verses
  if (norm.includes('الكرسي') || norm.includes('الحي القيوم')) {
    return { verseKey: '2:255', label: 'آية الكرسي — سورة البقرة: 255' };
  }
  if (norm.includes('ايه الدين') || norm.includes('اطول ايه')) {
    return { verseKey: '2:282', label: 'آية الدَّين — سورة البقرة: 282' };
  }
  if (norm.includes('ايه النور')) {
    return { verseKey: '24:35', label: 'آية النور — سورة النور: 35' };
  }
  if (norm.includes('الفاتحه')) {
    return { verseKey: '1:1', label: 'سورة الفاتحة' };
  }
  if (norm.includes('الاخلاص') || norm.includes('قل هو الله احد')) {
    return { verseKey: '112:1', label: 'سورة الإخلاص' };
  }
  return null;
}

async function fetchVerseAndTafsir(verseKey) {
  const [surahNum, ayahNum] = verseKey.split(':').map(n => parseInt(n, 10));
  let ayahText = '';
  let surahName = '';
  let tafsirText = '';
  let tafsirSource = '';
  let translationText = '';

  // 1. Try AlQuran Cloud for Uthmani text + Tafsir Al-Muyassar + English translation
  try {
    const aqUrl = `https://api.alquran.cloud/v1/ayah/${verseKey}/editions/quran-uthmani,ar.muyassar,en.sahih`;
    const r = await fetchWithTimeout(aqUrl, { headers: { 'Accept': 'application/json' } }, 8000);
    if (r.ok) {
      const d = await r.json();
      if (Array.isArray(d.data)) {
        const uthmani = d.data[0];
        const muyassar = d.data[1];
        const sahih = d.data[2];
        ayahText = uthmani?.text || '';
        surahName = uthmani?.surah?.name || '';
        tafsirText = muyassar?.text || '';
        tafsirSource = 'التفسير الميسر (مجمع الملك فهد)';
        translationText = sahih?.text || '';
      }
    }
  } catch (err) {
    console.warn('[AlQuranCloud Ayah Error]', err.message);
  }

  // 2. Also try Quran Foundation Tafsir API (ID 16 = Tafsir Al-Muyassar / 14 = Ibn Kathir)
  if (!tafsirText) {
    try {
      const qfTafsirUrl = `https://api.quran.com/api/v4/tafsirs/16/by_ayah/${verseKey}`;
      const r2 = await fetchWithTimeout(qfTafsirUrl, { headers: { 'Accept': 'application/json' } }, 8000);
      if (r2.ok) {
        const d2 = await r2.json();
        const raw = d2?.tafsir?.text || '';
        tafsirText = raw.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
        tafsirSource = d2?.tafsir?.resource_name || 'Quran Foundation Tafsir API';
      }
    } catch (err) {
      console.warn('[Quran.com Tafsir Error]', err.message);
    }
  }

  if (!ayahText && !tafsirText) return null;

  return {
    text: ayahText,
    surahNumber: surahNum,
    ayahNumber: ayahNum,
    surahName,
    verseKey,
    tafsir: tafsirText,
    tafsirSource,
    translation: translationText,
    link: `https://quran.com/${surahNum}/${ayahNum}`,
    ksuLink: `https://quran.ksu.edu.sa/index.php#aya=${surahNum}_${ayahNum}`
  };
}

app.get('/api/search/quran', async (req, res) => {
  const query = (req.query.q || '').trim();
  if (query.length < 2) {
    return res.json({ success: false, source: 'quran_foundation', reason: 'query_too_short', results: [] });
  }

  try {
    // 1. Check if query refers to a known verse / surah:ayah
    const knownRef = resolveKnownVerseReference(query);
    if (knownRef) {
      const verseData = await fetchVerseAndTafsir(knownRef.verseKey);
      if (verseData) {
        return res.json({
          success: true,
          source: 'quran_foundation',
          query,
          count: 1,
          results: [verseData]
        });
      }
    }

    // 2. Clean query and search Quran Foundation search endpoint
    const cleanSearch = buildCleanSearchQuery(query);
    const searchCandidates = [cleanSearch, query].filter(Boolean);

    for (const term of searchCandidates) {
      const qfUrl = `https://api.quran.com/api/v4/search?q=${encodeURIComponent(term)}&size=5&page=1&language=ar`;
      const response = await fetchWithTimeout(qfUrl, { headers: { 'Accept': 'application/json' } }, 9000);

      if (response.status === 204 || !response.ok) continue;

      const textBody = await response.text();
      if (!textBody) continue;

      const data = JSON.parse(textBody);
      const searchResults = data?.search?.results;

      if (Array.isArray(searchResults) && searchResults.length > 0) {
        // Enrich top 2 results with real Tafsir
        const enriched = await Promise.all(
          searchResults.slice(0, 3).map(async (r, idx) => {
            const keyParts = (r.verse_key || '').split(':');
            const surahNum = parseInt(keyParts[0], 10) || 1;
            const ayahNum = parseInt(keyParts[1], 10) || 1;
            const cleanText = (r.text || '').replace(/<[^>]+>/g, '').trim();

            let tafsir = '';
            let tafsirSource = '';
            if (idx < 2 && r.verse_key) {
              const full = await fetchVerseAndTafsir(r.verse_key);
              if (full) {
                tafsir = full.tafsir;
                tafsirSource = full.tafsirSource;
              }
            }

            return {
              text: cleanText,
              surahNumber: surahNum,
              ayahNumber: ayahNum,
              verseKey: r.verse_key,
              tafsir,
              tafsirSource,
              translation: r.translations?.[0]?.text?.replace(/<[^>]+>/g, '').trim() || '',
              link: `https://quran.com/${surahNum}/${ayahNum}`,
              ksuLink: `https://quran.ksu.edu.sa/index.php#aya=${surahNum}_${ayahNum}`,
              source: 'Quran Foundation — api.quran.com'
            };
          })
        );

        return res.json({
          success: true,
          source: 'quran_foundation',
          query,
          count: enriched.length,
          results: enriched
        });
      }
    }

    return res.json({
      success: false,
      source: 'quran_foundation',
      reason: 'no_results',
      results: []
    });
  } catch (err) {
    console.error('[Quran Foundation Search Error]', err.message);
    return res.json({
      success: false,
      source: 'quran_foundation',
      reason: err.name === 'AbortError' ? 'timeout' : err.message,
      results: []
    });
  }
});

// =====================================================================
// SOURCE 4: Gemini AI (Evidence Synthesis OR Final Fallback)
// =====================================================================
app.post('/api/gemini', async (req, res) => {
  const { query, apiKey, mode = 'fallback', evidence = [] } = req.body || {};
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

  let promptText = '';
  if (mode === 'synthesize' && Array.isArray(evidence) && evidence.length > 0) {
    const evidenceBlock = evidence.map((e, i) => (
      `[مصدر ${i + 1}]: ${e.title || ''}\nالرابط: ${e.link || ''}\nالنص المستخرج:\n${(e.content || e.tafsir || e.text || '').slice(0, 2200)}`
    )).join('\n\n---\n\n');

    promptText = `أنت «مساعد ميزان القرآني». لديك نصوص مستخرجة فعلياً من مصادر إسلامية موثوقة.
المطلوب:
1. أجب عن سؤال المستخدم باللغة العربية الواضحة والمباشرة استناداً حصراً إلى النصوص المستخرجة أدناه.
2. لخّص الحكم الشرعي أو التفسير بدقة، واذكر الأدلة (الآيات أو الأحاديث) الواردة في المصادر فقط، ولا تختلق أي دليل أو مرجع غير موجود في النص.
3. افصل بوضوح بين ما نصّ عليه المصدر وبين الشرح والتلخيص.
4. إذا اختلفت المصادر أو لم تكفِ للإجابة القاطعة، بيّن ذلك بوضوح.

سؤال المستخدم: ${query}

النصوص المستخرجة من المصادر:
${evidenceBlock}`;
  } else {
    promptText = `أنت «مساعد ميزان القرآني» — مرشد إسلامي رصين وموثوق.
أجب عن السؤال التالي باللغة العربية الفصحى الواضحة استناداً إلى القرآن الكريم وصحيح السنة النبوية وأقوال أئمة المسلمين المعتمدين.
التزم بالأمانة العلمية: لا تختلق آية أو حديثاً أو رقم فتوى، وإذا لم تكن متأكداً من أمر فاذكر ذلك بوضوح.

السؤال الشرعي:
${query}`;
  }

  const models = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro'];
  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
      const body = {
        contents: [{ role: 'user', parts: [{ text: promptText }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 1500 }
      };

      const response = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }, 15000);

      if (response.ok) {
        const data = await response.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          return res.json({
            success: true,
            source: 'gemini',
            mode,
            model,
            answer: text,
            disclaimer: mode === 'synthesize'
              ? '💡 تم تلخيص وشرح هذه الإجابة بواسطة الذكاء الاصطناعي استناداً إلى النصوص المستخرجة من المصادر المذكورة أدناه.'
              : '⚠️ هذه الإجابة مُولَّدة بالذكاء الاصطناعي (Google Gemini) كحل احتياطي أخير بعد عدم العثور على نتيجة مباشرة، ولا تُعد فتوى رسمية.'
          });
        }
      }
    } catch (err) {
      console.error(`[Gemini ${model} Error]`, err.message);
    }
  }

  return res.json({
    success: false,
    reason: 'all_models_failed',
    message: 'تعذر الاتصال بخدمة Gemini AI.'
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
  const fromEmail = process.env.EMAIL_FROM || 'Mizan Quran AI <onboarding@resend.dev>';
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
    'تأكيد البريد الإلكتروني — ميزان (Mizan Quran AI)',
    `<div dir="rtl" style="font-family:sans-serif;line-height:1.8">
      <h2>مرحباً ${userName}،</h2>
      <p>يرجى تأكيد بريدك الإلكتروني لتفعيل حسابك في <strong>ميزان • Mizan Quran AI</strong>:</p>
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
      'إعادة تعيين كلمة المرور — ميزان (Mizan Quran AI)',
      `<div dir="rtl" style="font-family:sans-serif;line-height:1.8">
        <h2>مرحباً ${result.user.name}،</h2>
        <p>تلقينا طلباً لإعادة تعيين كلمة المرور الخاصة بحسابك في <strong>ميزان • Mizan Quran AI</strong>:</p>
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
    service: 'Mizan Quran AI Server',
    timestamp: new Date().toISOString(),
    minRelevanceThreshold: DEFAULT_MIN_RELEVANCE,
    googleCseConfigured: Boolean(process.env.GOOGLE_CSE_KEY && process.env.GOOGLE_CSE_CX),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    databaseConnected: true,
    sources: ['islamweb', 'google', 'quran_foundation', 'gemini']
  });
});

// Export helpers for unit testing without starting listener when required
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n🕌 Mizan Quran AI Server running on http://localhost:${PORT}`);
  });
}

module.exports = {
  app,
  store,
  normalizeArabic,
  tokenizeArabic,
  scoreRelevance,
  isGenericIslamWebPage,
  buildCleanSearchQuery,
  resolveKnownVerseReference,
  extractIslamWebPage,
  validateIslamicVideoCandidate
};
