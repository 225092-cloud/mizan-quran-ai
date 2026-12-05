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

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, '..')));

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
// SOURCE 6: Prayer Rug Image Verification (Gemini Vision)
// =====================================================================
app.post('/api/verify-prayer-rug', async (req, res) => {
  const { imageBase64, mimeType = 'image/jpeg', apiKey } = req.body || {};
  const key = apiKey || process.env.GEMINI_API_KEY;

  if (!imageBase64 || typeof imageBase64 !== 'string') {
    return res.json({ success: false, visionAvailable: false, reason: 'missing_image' });
  }

  if (!key) {
    return res.json({ success: false, visionAvailable: false, reason: 'no_api_key' });
  }

  const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
  const prompt = `Look carefully at this photo taken by a user for a Fajr alarm "prayer rug challenge".
Determine whether the photo genuinely shows an Islamic prayer rug / prayer mat (سجادة صلاة / مصلى).
Reject anything that is NOT a real prayer rug (for example: a blank wall, floor, bedsheet, ceiling, hand, face, laptop/phone screen, random furniture, or completely blurry/dark photo).
Reply ONLY with valid JSON (no markdown fences) in this exact shape:
{"isPrayerRug": true or false, "confidence": 0.0 to 1.0, "detectedObject": "short description", "reasonArabic": "سبب قصير بالعربية يوضح ما تم رصده في الصورة"}`;

  const models = ['gemini-2.0-flash', 'gemini-1.5-flash'];
  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
      const response = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [
              { text: prompt },
              { inlineData: { mimeType, data: cleanBase64 } }
            ]
          }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 300 }
        })
      }, 12000);

      if (response.ok) {
        const data = await response.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          const conf = typeof parsed.confidence === 'number' ? parsed.confidence : 0;
          const uncertain = parsed.isPrayerRug === true && conf < 0.75;
          const isRug = parsed.isPrayerRug === true && conf >= 0.75;
          let reasonArabic = parsed.reasonArabic || '';
          if (uncertain) {
            reasonArabic = 'النموذج غير متأكد من وجود سجادة صلاة واضحة في الصورة. يرجى إعادة التقاط صورة واضحة للسجادة كاملة في إضاءة مناسبة.';
          } else if (!isRug && !reasonArabic) {
            reasonArabic = 'الصورة لا تحتوي على سجادة صلاة واضحة.';
          } else if (isRug && !reasonArabic) {
            reasonArabic = 'تم التعرف على سجادة الصلاة في الصورة.';
          }
          return res.json({
            success: true,
            visionAvailable: true,
            model,
            isPrayerRug: isRug,
            uncertain,
            confidence: conf,
            detectedObject: parsed.detectedObject || '',
            reasonArabic
          });
        }
      }
    } catch (err) {
      console.error(`[Verify Prayer Rug ${model} Error]`, err.message);
    }
  }

  return res.json({ success: false, visionAvailable: false, reason: 'vision_request_failed' });
});
// =====================================================================
// Home route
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
  normalizeArabic,
  tokenizeArabic,
  scoreRelevance,
  isGenericIslamWebPage,
  buildCleanSearchQuery,
  resolveKnownVerseReference,
  extractIslamWebPage,
  validateIslamicVideoCandidate
};
