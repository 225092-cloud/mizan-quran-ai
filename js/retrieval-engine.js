/**
 * Mizan (ميزان) — Evidence-Based Islamic Retrieval & Source Verification Engine
 *
 * Multi-Stage Pipeline (via /api/ask when server is online):
 * - Stage A: Question understanding (Egyptian/MSA normalization, intent & exclusions, multi-query generation)
 * - Stage B: Source-aware retrieval (Local verified Quran/Tafsir DB, IslamWeb, Hadith collections, Gemini Google Search Grounding, Google CSE, AlQuran Cloud)
 * - Stage C: Multi-signal relevance & intent-alignment ranking
 * - Stage D: Evidence verification before generation (rejects off-topic or unsupported candidates)
 * - Stage E: Grounded Arabic answer with traceable citations or honest abstention
 */

class MizaRetrievalEngine {
  constructor(config = {}) {
    this.config = {
      serverBaseUrl: config.serverBaseUrl || 'http://localhost:3000',
      geminiApiKey: config.geminiApiKey || (typeof localStorage !== 'undefined' ? localStorage.getItem('miza_gemini_api_key') : null) || null,
      timeoutMs: config.timeoutMs || 22000,
      minRelevanceScore: config.minRelevanceScore !== undefined ? config.minRelevanceScore : 0.35,
      ...config
    };

    this.requestCache = new Map();
    this.cacheTtlMs = 5 * 60 * 1000;
    this.retrievalLogs = [];
    this.serverOnline = null;
  }

  logEvent(stage, details) {
    const entry = {
      timestamp: new Date().toISOString(),
      stage,
      ...details
    };
    this.retrievalLogs.push(entry);
    if (this.retrievalLogs.length > 100) this.retrievalLogs.shift();
    return entry;
  }

  getRecentLogs() {
    return [...this.retrievalLogs];
  }

  normalizeArabic(text) {
    if (!text) return '';
    return text
      .trim()
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[\u0640ـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/[ىي]/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[؟?.,!،:؛"«»()\[\]#*{}~_]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  classifyQuestion(rawQuery) {
    const clean = rawQuery.trim();
    const norm = this.normalizeArabic(clean);

    let category = 'general_knowledge';
    let confidence = 0.75;

    if (
      norm.includes('صحه حديث') || norm.includes('درجه حديث') ||
      norm.includes('هل حديث') || norm.includes('تخريج حديث') ||
      norm.includes('رواه البخاري') || norm.includes('رواه مسلم') ||
      norm.includes('سند حديث') || norm.includes('متن حديث')
    ) {
      category = 'hadith_authenticity';
      confidence = 0.95;
    } else if (
      norm.includes('تفسير') || norm.includes('سوره') ||
      norm.includes('قصص القران') || norm.includes('اسباب النزول') ||
      norm.includes('معنى قوله تعالى') || norm.includes('ايه الكرسي')
    ) {
      category = 'tafsir_themes';
      confidence = 0.95;
    } else if (
      norm.includes('ايه') || norm.includes('في اي سوره') ||
      norm.includes('نص الايه') || norm.includes('قوله تعالى')
    ) {
      category = 'quran_verses';
      confidence = 0.92;
    } else if (
      norm.includes('حكم') || norm.includes('هل يجوز') ||
      norm.includes('هل حرام') || norm.includes('هل حلال') ||
      norm.includes('فتوى') || norm.includes('فتاوى') ||
      norm.includes('زكاه') || norm.includes('زواج') || norm.includes('طلاق') ||
      norm.includes('ميراث') || norm.includes('ربا') ||
      norm.includes('كفاره') || norm.includes('مبطلات') ||
      norm.includes('شروط') || norm.includes('اركان') || norm.includes('صلاه')
    ) {
      category = 'fiqh_rulings';
      confidence = 0.95;
    }

    const classification = {
      rawQuery: clean,
      normalizedQuery: norm,
      category,
      confidence,
      timestamp: new Date().toISOString()
    };

    this.logEvent('classification', classification);
    return classification;
  }

  async checkServer() {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${this.config.serverBaseUrl}/api/health`, {
        signal: controller.signal
      });
      clearTimeout(timeout);
      this.serverOnline = res.ok;
      return this.serverOnline;
    } catch {
      this.serverOnline = false;
      return false;
    }
  }

  // =========================================================================
  // TIER 1: ISLAMWEB SEARCH + CONTENT EXTRACTION (via backend)
  // =========================================================================
  async searchTier1_IslamWeb(query) {
    try {
      const url = `${this.config.serverBaseUrl}/api/search/islamweb?q=${encodeURIComponent(query)}&minScore=${this.config.minRelevanceScore}`;
      this.logEvent('tier1_attempt', { source: 'IslamWeb', url });

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);

      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (!res.ok) {
        this.logEvent('tier1_error', { source: 'IslamWeb', status: res.status });
        return { success: false, reason: `server_http_${res.status}` };
      }

      const data = await res.json();

      if (data.success && Array.isArray(data.results) && data.results.length > 0) {
        // Double-check that at least one result actually has extracted content
        const extracted = data.results.filter(r => r.extractionStatus === 'extracted' && r.content && r.content.length >= 40);
        if (extracted.length === 0) {
          this.logEvent('tier1_no_extracted', { source: 'IslamWeb', reason: 'no_extracted_content' });
          return { success: false, reason: 'no_extracted_content' };
        }

        this.logEvent('tier1_success', {
          source: 'IslamWeb',
          count: extracted.length,
          topScore: extracted[0].relevanceScore
        });

        return {
          success: true,
          sourceTier: 1,
          sourceName: 'إسلام ويب — IslamWeb (islamweb.net)',
          title: extracted[0].title,
          extractedItems: extracted,
          searchUrl: data.searchUrl,
          sourceLinks: extracted.map(r => ({
            name: r.title,
            url: r.link,
            desc: `إسلام ويب${r.fatwaId ? ` (فتوى رقم ${r.fatwaId})` : ''} — درجة الصلة: ${Math.round((r.relevanceScore || 0) * 100)}%`
          }))
        };
      }

      this.logEvent('tier1_miss', { source: 'IslamWeb', reason: data.reason || 'no_relevant_results' });
      return { success: false, reason: data.reason || 'no_relevant_results' };
    } catch (err) {
      this.logEvent('tier1_error', { source: 'IslamWeb', error: err.message });
      return { success: false, reason: err.name === 'AbortError' ? 'timeout' : err.message };
    }
  }

  // =========================================================================
  // TIER 2: GOOGLE SEARCH FOR TRUSTED ISLAMIC SOURCES (via backend)
  // =========================================================================
  async searchTier2_GoogleSearch(query) {
    try {
      const url = `${this.config.serverBaseUrl}/api/search/google?q=${encodeURIComponent(query)}&minScore=${this.config.minRelevanceScore}`;
      this.logEvent('tier2_attempt', { source: 'Google Search', url });

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);

      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (!res.ok) {
        this.logEvent('tier2_error', { source: 'Google', status: res.status });
        return { success: false, reason: `server_http_${res.status}` };
      }

      const data = await res.json();

      if (data.googleApiConfigured === false) {
        this.logEvent('tier2_skipped', { source: 'Google', reason: 'google_cse_not_configured' });
        return {
          success: false,
          skipped: true,
          reason: 'google_cse_not_configured',
          message: data.message
        };
      }

      if (data.success && Array.isArray(data.results) && data.results.length > 0) {
        const extracted = data.results.filter(r => r.extractionStatus === 'extracted' && r.content && r.content.length >= 40);
        if (extracted.length === 0) {
          return { success: false, reason: 'no_extracted_content' };
        }

        this.logEvent('tier2_success', { source: 'Google', count: extracted.length });
        return {
          success: true,
          sourceTier: 2,
          sourceName: 'بحث جوجل في المصادر الإسلامية الموثوقة (Google Search)',
          title: extracted[0].title,
          extractedItems: extracted,
          sourceLinks: extracted.map(r => ({
            name: r.title,
            url: r.link,
            desc: `${r.source || 'مصدر إسلامي موثوق'} — درجة الصلة: ${Math.round((r.relevanceScore || 0) * 100)}%`
          }))
        };
      }

      this.logEvent('tier2_miss', { source: 'Google', reason: data.reason || 'no_google_results' });
      return { success: false, reason: data.reason || 'no_google_results' };
    } catch (err) {
      this.logEvent('tier2_error', { source: 'Google', error: err.message });
      return { success: false, reason: err.name === 'AbortError' ? 'timeout' : err.message };
    }
  }

  // =========================================================================
  // TIER 3: QURAN FOUNDATION & ALQURAN CLOUD (via backend)
  // =========================================================================
  async searchTier3_QuranFoundation(query) {
    try {
      const url = `${this.config.serverBaseUrl}/api/search/quran?q=${encodeURIComponent(query)}`;
      this.logEvent('tier3_attempt', { source: 'Quran Foundation', url });

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);

      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (!res.ok) {
        this.logEvent('tier3_error', { source: 'Quran Foundation', status: res.status });
        return { success: false, reason: `server_http_${res.status}` };
      }

      const data = await res.json();

      if (data.success && Array.isArray(data.results) && data.results.length > 0) {
        this.logEvent('tier3_success', { source: 'Quran Foundation', count: data.results.length });

        const quranVerses = data.results.map(r => ({
          text: r.text,
          surahNumber: r.surahNumber,
          ayahNumber: r.ayahNumber,
          surahName: r.surahName || '',
          verseKey: r.verseKey,
          tafsir: r.tafsir || '',
          tafsirSource: r.tafsirSource || '',
          translation: r.translation || '',
          link: r.link,
          ksuLink: r.ksuLink || `https://quran.ksu.edu.sa/index.php#aya=${r.surahNumber}_${r.ayahNumber}`,
          quranComLink: `https://quran.com/${r.surahNumber}/${r.ayahNumber}`
        }));

        return {
          success: true,
          sourceTier: 3,
          sourceName: 'Quran Foundation (api.quran.com) والتفسير الميسر',
          title: `الآيات والتفسير المعتمد: «${query}»`,
          quran: quranVerses,
          extractedItems: quranVerses.map(q => ({
            title: `${q.surahName || `سورة ${q.surahNumber}`} — الآية ${q.ayahNumber}`,
            link: q.quranComLink,
            content: `${q.text}\n\n${q.tafsir ? `التفسير (${q.tafsirSource || 'التفسير الميسر'}): ${q.tafsir}` : ''}`
          })),
          sourceLinks: quranVerses.map(q => ({
            name: `${q.surahName || `سورة ${q.surahNumber}`} (${q.verseKey}) على Quran.com`,
            url: q.quranComLink,
            desc: q.tafsirSource || 'النص القرآني والتفسير'
          }))
        };
      }

      this.logEvent('tier3_miss', { source: 'Quran Foundation', reason: data.reason || 'no_quran_results' });
      return { success: false, reason: data.reason || 'no_quran_results' };
    } catch (err) {
      this.logEvent('tier3_error', { source: 'Quran Foundation', error: err.message });
      return { success: false, reason: err.name === 'AbortError' ? 'timeout' : err.message };
    }
  }

  // =========================================================================
  // TIER 4: GEMINI AI (Evidence Synthesis OR Final Fallback)
  // =========================================================================
  async callGemini(query, mode = 'fallback', evidenceItems = []) {
    const apiKey = this.config.geminiApiKey || (typeof localStorage !== 'undefined' ? localStorage.getItem('miza_gemini_api_key') : null);
    try {
      const url = `${this.config.serverBaseUrl}/api/gemini`;
      this.logEvent('tier4_attempt', { source: 'Gemini AI', mode });

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs + 5000);

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          apiKey,
          mode,
          evidence: evidenceItems
        }),
        signal: controller.signal
      });
      clearTimeout(timeout);

      if (!res.ok) return { success: false, reason: `server_http_${res.status}` };
      const data = await res.json();
      if (data.success) {
        this.logEvent('tier4_success', { model: data.model, mode });
      }
      return data;
    } catch (err) {
      this.logEvent('tier4_error', { mode, error: err.message });
      return { success: false, reason: err.name === 'AbortError' ? 'timeout' : err.message };
    }
  }

  // =========================================================================
  // DIRECT BROWSER FALLBACK (when backend server is offline)
  // =========================================================================
  async searchDirectQuranAPI(query) {
    try {
      const cleanSearch = query.replace(/^(ما تفسير|ما هي|ما هو|ما معنى|ما حكم|ابحث عن)\s+/i, '').trim();
      if (!cleanSearch || cleanSearch.length < 3) return { success: false };

      // 1. Try AlQuran Cloud public search (supports CORS and returns clean Arabic matches)
      const aqUrl = `https://api.alquran.cloud/v1/search/${encodeURIComponent(cleanSearch)}/all/quran-simple-clean`;
      const c1 = new AbortController();
      const t1 = setTimeout(() => c1.abort(), 8000);
      try {
        const aqRes = await fetch(aqUrl, { headers: { 'Accept': 'application/json' }, signal: c1.signal });
        clearTimeout(t1);
        if (aqRes.ok) {
          const aqData = await aqRes.json();
          const matches = aqData?.data?.matches;
          if (Array.isArray(matches) && matches.length > 0) {
            const quranVerses = matches.slice(0, 4).map(m => ({
              text: m.text || '',
              surahNumber: m.surah?.number || 1,
              ayahNumber: m.numberInSurah || 1,
              surahName: m.surah?.name || '',
              verseKey: `${m.surah?.number || 1}:${m.numberInSurah || 1}`,
              link: `https://quran.com/${m.surah?.number || 1}/${m.numberInSurah || 1}`,
              ksuLink: `https://quran.ksu.edu.sa/index.php#aya=${m.surah?.number || 1}_${m.numberInSurah || 1}`,
              quranComLink: `https://quran.com/${m.surah?.number || 1}/${m.numberInSurah || 1}`
            }));
            return {
              success: true,
              sourceTier: 3,
              sourceName: 'القرآن الكريم — AlQuran Cloud (اتصال مباشر)',
              title: `الآيات القرآنية المتعلقة بـ: «${cleanSearch}»`,
              quran: quranVerses,
              sourceLinks: quranVerses.map(q => ({
                name: `${q.surahName || `سورة ${q.surahNumber}`} (${q.verseKey})`,
                url: q.quranComLink,
                desc: 'النص القرآني الموثق'
              }))
            };
          }
        }
      } catch {
        clearTimeout(t1);
      }

      // 2. Try Quran.com v4 search as secondary direct browser fallback
      const qfUrl = `https://api.quran.com/api/v4/search?q=${encodeURIComponent(cleanSearch)}&size=5&page=1&language=ar`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(qfUrl, { headers: { 'Accept': 'application/json' }, signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok && res.status !== 204) {
        const text = await res.text();
        if (!text) return { success: false };
        const data = JSON.parse(text);
        const results = data?.search?.results;
        if (Array.isArray(results) && results.length > 0) {
          const quranVerses = results.map(r => {
            const keyParts = (r.verse_key || '').split(':');
            return {
              text: (r.text || '').replace(/<[^>]+>/g, '').trim(),
              surahNumber: parseInt(keyParts[0], 10) || 1,
              ayahNumber: parseInt(keyParts[1], 10) || 1,
              verseKey: r.verse_key,
              translation: r.translations?.[0]?.text?.replace(/<[^>]+>/g, '').trim() || '',
              link: `https://quran.com/${keyParts[0]}/${keyParts[1]}`,
              ksuLink: `https://quran.ksu.edu.sa/index.php#aya=${keyParts[0]}_${keyParts[1]}`,
              quranComLink: `https://quran.com/${keyParts[0]}/${keyParts[1]}`
            };
          });

          return {
            success: true,
            sourceTier: 3,
            sourceName: 'Quran Foundation — api.quran.com (اتصال مباشر)',
            title: `نتائج البحث القرآني المباشر: «${cleanSearch}»`,
            quran: quranVerses,
            sourceLinks: [{ name: 'Quran.com', url: `https://quran.com/search?q=${encodeURIComponent(cleanSearch)}`, desc: 'بحث قرآني' }]
          };
        }
      }
    } catch (err) {
      this.logEvent('direct_quran_error', { error: err.message });
    }
    return { success: false };
  }

  // =========================================================================
  // HELPER: Build concise Arabic summary from extracted fatwa text (no AI needed)
  // =========================================================================
  buildExtractiveSummary(extractedItems) {
    if (!Array.isArray(extractedItems) || extractedItems.length === 0) return '';
    const primary = extractedItems[0];
    let text = (primary.content || '').trim();

    // Strip common opening salutation to surface the ruling directly
    text = text.replace(/^الحمد لله،?\s*والصلاة والسلام على رسول الله،?\s*وعلى آله وصحبه،?\s*أما بعد:?\s*/i, '').trim();

    // Return first ~650 chars ending cleanly at a sentence boundary
    if (text.length <= 650) return text;
    const cut = text.slice(0, 650);
    const lastPeriod = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('،'));
    return (lastPeriod > 250 ? cut.slice(0, lastPeriod + 1) : cut) + '...';
  }

  // =========================================================================
  // TIER 0: Local Islamic Knowledge Database (Searched First)
  // =========================================================================
  async searchTier0_LocalKnowledge(query, classificationCategory = 'general_knowledge') {
    const categoryMap = {
      quran_verses: 'quran',
      tafsir_themes: 'tafsir',
      hadith_authenticity: 'hadith',
      fiqh_rulings: 'fatwa',
      general_knowledge: 'all'
    };
    const dbCategory = categoryMap[classificationCategory] || 'all';

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const url = `${this.config.serverBaseUrl}/api/knowledge/search?q=${encodeURIComponent(query)}&category=${encodeURIComponent(dbCategory)}&limit=5`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) return { success: false, reason: `HTTP_${res.status}` };
      const data = await res.json();
      const results = Array.isArray(data.results) ? data.results : [];
      const strong = results.filter(r => r.relevanceScore >= Math.max(0.45, this.config.minRelevanceScore));
      if (strong.length === 0) {
        return { success: false, reason: 'no_sufficient_local_match' };
      }

      const formatted = strong.map(item => ({
        title: item.title,
        content: item.originalText,
        text: item.originalText,
        extractedText: item.originalText,
        sourceName: item.sourceName,
        reference: item.reference,
        link: item.url || '',
        url: item.url || '',
        authenticityGrade: item.authenticityGrade || '',
        relevanceScore: item.relevanceScore,
        category: item.category
      }));

      this.logEvent('tier0_local_knowledge', { count: formatted.length, topScore: formatted[0].relevanceScore });
      return {
        success: true,
        sourceTier: 0,
        sourceName: 'قاعدة المعرفة الإسلامية المحلية (Mizan Knowledge Library)',
        title: formatted[0].title,
        extractedItems: formatted,
        results: formatted,
        sourceLinks: formatted
          .filter(it => it.link)
          .map(it => ({
            name: it.title,
            url: it.link,
            desc: `${it.sourceName}${it.authenticityGrade ? ` • ${it.authenticityGrade}` : ''}`
          }))
      };
    } catch (err) {
      this.logEvent('tier0_error', { error: err.message });
      return { success: false, reason: err.message };
    }
  }

  async saveVerifiedToLocalDb(items) {
    if (!this.serverOnline || !Array.isArray(items) || items.length === 0) return;
    try {
      await fetch(`${this.config.serverBaseUrl}/api/knowledge/save-verified`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items })
      });
    } catch {
      // Non-blocking cache write
    }
  }

  // =========================================================================
  // UNIFIED BACKEND PIPELINE (/api/ask)
  // =========================================================================
  async callUnifiedPipeline(query) {
    const apiKey = this.config.geminiApiKey || (typeof localStorage !== 'undefined' ? localStorage.getItem('miza_gemini_api_key') : null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const res = await fetch(`${this.config.serverBaseUrl}/api/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, apiKey: apiKey || undefined }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      clearTimeout(timer);
      this.logEvent('unified_pipeline_error', { error: err.message });
      return null;
    }
  }

  formatUnifiedPipelineResult(rawQuery, data) {
    if (!data || !data.verified) {
      const attempted = (data?.attemptedSources || []).map((s, idx) => ({
        tier: idx + 1,
        name: s.source,
        status: s.status
      }));
      return this.formatAnswer(rawQuery, { found: false }, 0, attempted, null);
    }

    const quranList = Array.isArray(data.quran) ? data.quran : [];
    const items = Array.isArray(data.verifiedItems) ? data.verifiedItems : [];
    const synth = data.synthesis || null;

    let md = `✨ **${items[0]?.title || quranList[0]?.surahName || 'الإجابة الموثقة من المصادر الإسلامية'}**\n\n`;

    if (synth && synth.answerArabic) {
      md += `### 💡 الخلاصة والحكم المستند إلى المصادر:\n${synth.answerArabic}\n\n`;
      if (synth.isGoogleGrounded) {
        md += `> 🔍 *تم التحقق عبر بحث جوجل الموثق (Google Search Grounding) ومراجعة المصادر المرفقة.*\n\n`;
      } else {
        md += `> 💡 *ملخص مستند حصراً إلى النصوص المستخرجة أدناه.*\n\n`;
      }
      if (synth.scholarlyDifferences) {
        md += `### ⚖️ الخلاف الفقهي المعتبر:\n${synth.scholarlyDifferences}\n\n`;
      }
      if (synth.limitations) {
        md += `> ⚠️ **ملاحظة:** ${synth.limitations}\n\n`;
      }
    } else if (items.length > 0 && items[0].sourceType !== 'hadith') {
      const summary = this.buildExtractiveSummary(items);
      if (summary) {
        md += `### 💡 الجواب المستخرج من المصدر:\n${summary}\n\n`;
      }
    }

    // Direct quotes if verified separately
    if (synth && Array.isArray(synth.directQuotes) && synth.directQuotes.length > 0) {
      md += `### 📌 اقتباسات مباشرة من المصادر:\n`;
      synth.directQuotes.slice(0, 3).forEach(q => {
        if (q && String(q).trim()) md += `> «${String(q).trim()}»\n`;
      });
      md += `\n`;
    }

    // Quran & Tafsir Section
    if (quranList.length > 0) {
      md += `### 📖 النص القرآني والتفسير المعتمد:\n`;
      quranList.forEach(q => {
        const displayText = q.text && q.text.startsWith('﴿') ? q.text : `﴿${q.text}﴾`;
        md += `**${displayText}**\n`;
        if (q.surahNumber && q.ayahNumber) {
          md += `*[${q.surahName ? q.surahName : `سورة رقم ${q.surahNumber}`} — الآية ${q.ayahNumber}]*\n`;
        }
        if (q.tafsir) {
          md += `> **التفسير (${q.tafsirSource || 'التفسير الميسر'}):** ${q.tafsir}\n`;
        }
        if (q.translation) {
          md += `*الترجمة:* "${q.translation}"\n`;
        }
        md += `🔗 [عرض في Quran.com](${q.quranComLink || q.link}) • [مصحف جامعة الملك سعود](${q.ksuLink})\n\n`;
      });
    }

    // Hadith Section
    const hadithItems = items.filter(it => it.sourceType === 'hadith');
    if (hadithItems.length > 0) {
      md += `### 📜 الأحاديث والمصادر الحديثية:\n`;
      hadithItems.slice(0, 3).forEach(h => {
        md += `**${h.title}**\n`;
        if (h.collection || h.hadithNumber) {
          md += `- **المصدر:** ${h.collection || h.publisher}${h.hadithNumber ? ` (رقم: ${h.hadithNumber})` : ''}\n`;
        }
        if (h.authenticityGrade) {
          md += `- **درجة الحكم / التحقيق:** ${h.authenticityGrade}\n`;
        } else {
          md += `- **درجة الحكم:** لم يُتحقق من درجة الحكم آلياً.\n`;
        }
        md += `> ${String(h.text || h.content || '').slice(0, 900)}\n`;
        if (h.link) md += `🔗 [التحقق في المصدر](${h.link})\n\n`;
      });
    }

    // Extracted Fatwa / Search Snippet Passages (clearly distinguished)
    const fatwaItems = items.filter(it => it.sourceType !== 'hadith');
    if (fatwaItems.length > 0) {
      const hasFullFatwa = fatwaItems.some(it => it.evidenceKind === 'full_fatwa' || (it.content && it.content.length >= 120));
      md += hasFullFatwa
        ? `### 📄 الفتوى الكاملة / النص المستخرج من المصدر:\n`
        : `### 🔎 مقتطفات البحث (ليست فتوى كاملة — راجع الرابط الأصلي):\n`;
      fatwaItems.slice(0, 2).forEach((item, idx) => {
        const isSnippetOnly = item.evidenceKind === 'snippet' || (!item.content && item.snippet);
        const kindBadge = isSnippetOnly ? 'مقتطف بحث' : 'فتوى / نص كامل مستخرج';
        md += `**${idx + 1}. [${item.title}](${item.link})** *(${kindBadge})*`;
        if (item.fatwaId) md += ` *(فتوى رقم: ${item.fatwaId})*`;
        if (item.publisher) md += ` — *${item.publisher}*`;
        md += `\n`;
        if (item.question) {
          md += `- **السؤال في الفتوى:** ${item.question}\n`;
        }
        const bodyTxt = isSnippetOnly ? (item.snippet || item.content || '') : (item.content || item.text || item.snippet || '');
        if (bodyTxt) {
          const excerpt = bodyTxt.slice(0, 900);
          md += `> ${excerpt}${bodyTxt.length > 900 ? '...' : ''}\n\n`;
        }
      });
    }

    // Verified Citations List (source titles & URLs keep opening original external pages)
    const citations = Array.isArray(data.citations) ? data.citations : [];
    if (citations.length > 0) {
      const kindLabels = {
        full_fatwa: 'فتوى كاملة',
        snippet: 'مقتطف بحث',
        hadith: 'حديث',
        quran_verse: 'آية قرآنية',
        direct_answer: 'إجابة مباشرة'
      };
      md += `### 📚 المصادر الموثقة المستخدمة:\n`;
      citations.forEach(c => {
        const metaParts = [c.publisher];
        if (c.evidenceKind && kindLabels[c.evidenceKind]) metaParts.push(kindLabels[c.evidenceKind]);
        if (c.fatwaId) metaParts.push(`فتوى رقم ${c.fatwaId}`);
        if (c.verseKey) metaParts.push(`الآية ${c.verseKey}`);
        if (c.authenticityGrade) metaParts.push(c.authenticityGrade);
        const metaStr = metaParts.filter(Boolean).join(' • ');
        if (c.url) {
          md += `- 🔗 [${c.title}](${c.url})${metaStr ? ` — *${metaStr}*` : ''}\n`;
        } else {
          md += `- 📖 **${c.title}**${metaStr ? ` — *${metaStr}*` : ''}\n`;
        }
      });
    }

    // Related Questions (in-app clickable queries — never redirect to external sites)
    const relatedQuestions = Array.isArray(data.relatedQuestions) ? data.relatedQuestions : [];
    if (relatedQuestions.length > 0) {
      md += `\n### ❓ أسئلة ذات صلة (اضغط للإجابة داخل ميزان):\n`;
      relatedQuestions.slice(0, 4).forEach(q => {
        const cleanQ = String(q || '').replace(/[\[\]()]/g, ' ').replace(/\s+/g, ' ').trim();
        if (cleanQ) {
          md += `- [${cleanQ}](ask:${encodeURIComponent(q)})\n`;
        }
      });
    }

    return md.trim();
  }

  // =========================================================================
  // MAIN PIPELINE: Unified /api/ask -> Fallback Direct Quran (if offline)
  // =========================================================================
  async processQuery(rawQuery, context = null) {
    const startTime = Date.now();
    const cleanPrompt = (rawQuery || '').trim();
    if (!cleanPrompt) {
      return {
        answer: 'يرجى كتابة سؤالك ليتم البحث في المصادر الإسلامية المعتمدة.',
        evidence: { found: false },
        latency: 0
      };
    }

    const normKey = this.normalizeArabic(cleanPrompt);
    const cached = this.requestCache.get(normKey);
    if (cached && (Date.now() - cached.timestamp < this.cacheTtlMs)) {
      this.logEvent('cache_hit', { normKey });
      return { ...cached.result, fromCache: true, latency: Date.now() - startTime };
    }

    const classification = this.classifyQuestion(cleanPrompt);

    if (!this.serverOnline) {
      await this.checkServer();
    }

    let formattedAnswer = '';
    let evidence = { found: false };
    let selectedTier = 0;
    let attemptedTiers = [];

    if (this.serverOnline) {
      const unified = await this.callUnifiedPipeline(cleanPrompt);
      if (unified) {
        attemptedTiers = (unified.attemptedSources || []).map((s, idx) => ({
          tier: idx + 1,
          name: s.source,
          status: s.status
        }));
        formattedAnswer = this.formatUnifiedPipelineResult(cleanPrompt, unified);
        evidence = {
          found: Boolean(unified.verified),
          success: Boolean(unified.verified),
          supportStatus: unified.supportStatus,
          citations: unified.citations || [],
          attemptedSources: unified.attemptedSources || []
        };
        selectedTier = unified.verified ? 1 : 0;
        const latency = Date.now() - startTime;
        const finalResult = {
          answer: formattedAnswer,
          sourceTier: selectedTier,
          evidence,
          classification,
          attemptedTiers,
          latency
        };
        this.requestCache.set(normKey, { timestamp: Date.now(), result: finalResult });
        this.logEvent('pipeline_complete', { verified: unified.verified, supportStatus: unified.supportStatus, latency });
        return finalResult;
      }
    }

    // BACKEND SERVER OFFLINE: Direct CORS Quran Search only (never fabricate rulings)
    this.logEvent('server_offline', { message: 'Backend server is not reachable' });
    attemptedTiers.push({ tier: 3, name: 'البحث القرآني المباشر (AlQuran Cloud / Quran.com)', status: 'attempting' });
    const directQuran = await this.searchDirectQuranAPI(cleanPrompt);
    if (directQuran.success) {
      attemptedTiers[0].status = 'found';
      evidence = directQuran;
      selectedTier = 3;
    } else {
      attemptedTiers[0].status = 'no_results';
      evidence = {
        found: false,
        attemptedTiers,
        geminiMessage: 'السيرفر الخلفي غير متصل.'
      };
    }

    formattedAnswer = this.formatAnswer(cleanPrompt, evidence, selectedTier, attemptedTiers, null);
    const latency = Date.now() - startTime;
    const finalResult = {
      answer: formattedAnswer,
      sourceTier: selectedTier,
      evidence: { ...evidence, found: !!(evidence && evidence.success) },
      classification,
      attemptedTiers,
      latency
    };
    this.requestCache.set(normKey, { timestamp: Date.now(), result: finalResult });
    return finalResult;
  }

  // =========================================================================
  // EVIDENCE-BASED ANSWER FORMATTER
  // Clearly separates extracted source content from summary/explanation
  // =========================================================================
  formatAnswer(rawQuery, evidence, selectedTier, attemptedTiers, quranSupplement = null) {
    // Case 1: Verified evidence retrieved and extracted from Tiers 1-3
    if (evidence && evidence.success && !evidence.isGeminiFallback) {
      let md = `✨ **${evidence.title || 'الإجابة الموثقة من المصادر الإسلامية'}**\n\n`;
      md += `> 🏛️ **المصدر المعتمد:** ${evidence.sourceName}\n\n`;

      // Section A: Direct Answer / Summary (clearly labeled if AI-assisted vs extractive)
      if (evidence.aiSynthesis && evidence.aiSynthesis.answer) {
        md += `### 💡 الخلاصة والشرح (مبني على النصوص المستخرجة):\n${evidence.aiSynthesis.answer}\n\n`;
        md += `> ${evidence.aiSynthesis.disclaimer}\n\n`;
      } else if (evidence.extractedItems && evidence.extractedItems.length > 0 && selectedTier !== 3) {
        const summary = this.buildExtractiveSummary(evidence.extractedItems);
        if (summary) {
          md += `### 💡 الجواب المستخرج من المصدر:\n${summary}\n\n`;
        }
      }

      // Section B: Quranic Verses & Tafsir (from Tier 3 or supplement)
      const quranList = evidence.quran || quranSupplement?.quran || [];
      if (quranList.length > 0) {
        md += `### 📖 النص القرآني والتفسير المعتمد:\n`;
        quranList.forEach(q => {
          const displayText = q.text.startsWith('﴿') ? q.text : `﴿${q.text}﴾`;
          md += `**${displayText}**\n`;
          if (q.surahNumber && q.ayahNumber) {
            md += `*[${q.surahName ? q.surahName : `سورة رقم ${q.surahNumber}`} — الآية ${q.ayahNumber}]*\n`;
          }
          if (q.tafsir) {
            md += `> **التفسير (${q.tafsirSource || 'التفسير الميسر'}):** ${q.tafsir}\n`;
          }
          if (q.translation) {
            md += `*الترجمة:* "${q.translation}"\n`;
          }
          md += `🔗 [عرض في Quran.com](${q.quranComLink}) • [مصحف جامعة الملك سعود](${q.ksuLink})\n\n`;
        });
      }

      // Section C: Actual Extracted Source Excerpts (separated from summary)
      if (evidence.extractedItems && evidence.extractedItems.length > 0 && selectedTier !== 3) {
        md += `### 📄 النص المستخرج من المصدر للمراجعة والتوثيق:\n`;
        evidence.extractedItems.slice(0, 2).forEach((item, idx) => {
          md += `**${idx + 1}. [${item.title}](${item.link})**`;
          if (item.fatwaId) md += ` *(فتوى رقم: ${item.fatwaId})*`;
          md += `\n`;
          if (item.question) {
            md += `- **السؤال في الفتوى:** ${item.question}\n`;
          }
          const excerpt = (item.content || '').slice(0, 900);
          md += `> ${excerpt}${item.content && item.content.length > 900 ? '...' : ''}\n\n`;
        });
      }

      // Section D: Direct Source Links
      const allLinks = [
        ...(evidence.sourceLinks || []),
        ...(quranSupplement?.sourceLinks || [])
      ];
      if (allLinks.length > 0) {
        md += `### 📚 الروابط المباشرة للمصادر:\n`;
        allLinks.forEach(src => {
          md += `- 🔗 [${src.name}](${src.url}) — *${src.desc}*\n`;
        });
      }

      return md.trim();
    }

    // Case 2: Gemini Final Fallback (Tier 4)
    if (evidence && evidence.success && evidence.isGeminiFallback) {
      let md = `✨ **${evidence.title}**\n\n`;
      md += `> 🤖 **تنبيه:** لم يتم العثور على نتيجة مباشرة ذات صلة كافية في المصادر المستخرجة، فتم استخدام الذكاء الاصطناعي كحل احتياطي أخير.\n\n`;
      md += `${evidence.geminiDisclaimer}\n\n`;
      md += `### 💡 الإجابة الاسترشادية:\n${evidence.directAnswer}\n\n`;
      if (evidence.sourceLinks && evidence.sourceLinks.length > 0) {
        md += `### 🔍 روابط للتحقق المباشر:\n`;
        evidence.sourceLinks.forEach(src => {
          md += `- 🔗 [${src.name}](${src.url}) — *${src.desc}*\n`;
        });
      }
      return md.trim();
    }

    // Case 3: No sufficiently relevant verified source found
    const qEnc = encodeURIComponent(rawQuery);
    const statusMap = {
      found: '✅ تم العثور على نتيجة',
      not_configured: '⚙️ غير مُعد (لم يتم ضبط مفتاح API على السيرفر)',
      no_results: '❌ لم يُعثر على نتائج مطابقة',
      no_relevant_results: '❌ النتائج المسترجعة لم تحقق حد الصلة المطلوب',
      below_relevance_threshold: '❌ النتائج المسترجعة غير مرتبطة بالسؤال',
      extraction_failed_or_irrelevant: '⚠️ تعذر استخراج محتوى كافٍ من الصفحات',
      timeout: '⏱️ انتهت مهلة الاتصال',
      unavailable: '⚠️ الخدمة غير متاحة أو المفتاح غير مُعد'
    };

    return `🔍 **نتيجة البحث:**
*"${rawQuery}"*

⚠️ **لم نتمكن من التحقق من إجابة موثوقة لهذا السؤال من المصادر المتاحة حالياً.**
حرصاً على الأمانة العلمية، لا نعرض نتائج غير مرتبطة أو أحكاماً غير موثقة.

### 📋 تفاصيل محاولات البحث:
${attemptedTiers.map(t => `${t.tier}. **${t.name}:** ${statusMap[t.status] || t.status}`).join('\n')}
${!this.serverOnline ? '\n> ⚠️ **ملاحظة:** السيرفر الخلفي غير متصل حالياً (`http://localhost:3000`).\n' : ''}
---
### 📚 يمكنك البحث مباشرة في المصادر المعتمدة:
1. 🌐 [البحث في فتاوى إسلام ويب](https://www.islamweb.net/ar/fatwa/?page=websearch&stxt=${qEnc})
2. 📖 [البحث في القرآن الكريم — Quran.com](https://quran.com/search?q=${qEnc})
3. 🔍 [الموسوعة الحديثية — الدرر السنية](https://dorar.net/hadith/search?q=${qEnc})`;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MizaRetrievalEngine };
}
if (typeof window !== 'undefined') {
  window.MizaRetrievalEngine = MizaRetrievalEngine;
}
