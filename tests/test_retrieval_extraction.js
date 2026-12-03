/**
 * Unit tests for relevance filtering, generic page exclusion,
 * extraction failure handling, and source attribution.
 */
const assert = require('assert');
const {
  normalizeArabic,
  scoreRelevance,
  isGenericIslamWebPage,
  buildCleanSearchQuery,
  resolveKnownVerseReference,
  extractIslamWebPage
} = require('../server/server');
const { MizaRetrievalEngine } = require('../js/retrieval-engine');

async function runTests() {
  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      passed++;
      console.log(`✅ ${name}`);
    } catch (err) {
      failed++;
      console.error(`❌ ${name}\n   ${err.message}`);
    }
  }

  await test('1. Arabic normalization strips diacritics and unifies letters', () => {
    const out = normalizeArabic('مَا حُكْمُ تَأْخِيرِ صَلَاةِ الفَجْرِ؟');
    assert.strictEqual(out, 'ما حكم تاخير صلاه الفجر');
  });

  await test('2. Relevance scoring ranks Fajr fatwa high and rejects poppy seeds / clothing zakat', () => {
    const query = 'ما حكم تأخير صلاة الفجر عن وقتها؟';
    const relevantScore = scoreRelevance(
      query,
      'حكم تأخير صلاة الصبح',
      'تأخير صلاة الفجر حتى يخرج وقتها كبيرة من الكبائر'
    );
    const poppyScore = scoreRelevance(
      query,
      'حكم استعمال بذور الخشخاش في المعجنات',
      'هل يجوز تناول بذور الخشخاش على المخبوزات'
    );
    const clothingScore = scoreRelevance(
      query,
      'كيفية حساب زكاة الملابس التجارية المعروضة والمخزنة منذ سنوات',
      'زكاة عروض التجارة والملابس'
    );

    assert(relevantScore >= 0.4, `Expected relevantScore >= 0.4, got ${relevantScore}`);
    assert(poppyScore < 0.25, `Expected poppyScore < 0.25, got ${poppyScore}`);
    assert(clothingScore < 0.25, `Expected clothingScore < 0.25, got ${clothingScore}`);
  });

  await test('3. Generic IslamWeb pages (livefatwa, aboutus, index) are excluded', () => {
    assert.strictEqual(isGenericIslamWebPage('https://www.islamweb.net/ar/fatwa/livefatwa.php', 'الفتوى المباشرة'), true);
    assert.strictEqual(isGenericIslamWebPage('https://www.islamweb.net/ar/fatwa/index.php?page=fatwa', 'الفتاوى'), true);
    assert.strictEqual(isGenericIslamWebPage('https://www.islamweb.net/ar/article/226930/', 'وثيقة الخصوصية'), true);
    assert.strictEqual(isGenericIslamWebPage('https://www.islamweb.net/ar/fatwa/121994/حكم-تأخير-صلاة-الصبح', 'حكم تأخير صلاة الصبح'), false);
  });

  await test('4. Clean search query removes filler words', () => {
    const clean = buildCleanSearchQuery('ما حكم تأخير صلاة الفجر عن وقتها؟ مع ذكر الدليل والمصدر.');
    assert(!clean.includes('المصدر'), 'Should strip filler word المصدر');
    assert(clean.includes('تاخير') && clean.includes('الفجر'), `Unexpected clean query: ${clean}`);
  });

  await test('5. Known verse resolver maps Ayat al-Kursi to 2:255', () => {
    const ref = resolveKnownVerseReference('ما تفسير آية الكرسي؟');
    assert.deepStrictEqual(ref.verseKey, '2:255');
  });

  await test('6. Extraction failure on unreachable URL returns extractionStatus=failed (never fabricates)', async () => {
    const res = await extractIslamWebPage('http://127.0.0.1:59999/nonexistent');
    assert.strictEqual(res.extractionStatus, 'failed');
    assert(res.extractionError, 'Should report extractionError');
    assert(!res.content, 'Should not invent content on failure');
  });

  await test('7. Retrieval engine formats extracted evidence separately from summary and cites links', () => {
    const engine = new MizaRetrievalEngine({ serverBaseUrl: 'http://localhost:3000' });
    const formatted = engine.formatAnswer(
      'ما حكم تأخير صلاة الفجر؟',
      {
        success: true,
        sourceTier: 1,
        sourceName: 'إسلام ويب — IslamWeb (islamweb.net)',
        title: 'حكم تأخير صلاة الصبح',
        extractedItems: [{
          fatwaId: '121994',
          title: 'حكم تأخير صلاة الصبح',
          question: 'هل يجوز أن أصلي صلاة الفجر متأخرة؟',
          content: 'الحمد لله، والصلاة والسلام على رسول الله، أما بعد: فإن تعمد تأخير صلاة الفجر حتى يخرج وقتها كبيرة من أكبر الكبائر.',
          link: 'https://www.islamweb.net/ar/fatwa/121994/حكم-تأخير-صلاة-الصبح',
          relevanceScore: 0.85,
          extractionStatus: 'extracted'
        }],
        sourceLinks: [{
          name: 'حكم تأخير صلاة الصبح',
          url: 'https://www.islamweb.net/ar/fatwa/121994/حكم-تأخير-صلاة-الصبح',
          desc: 'إسلام ويب (فتوى رقم 121994)'
        }]
      },
      1,
      [{ tier: 1, name: 'إسلام ويب (IslamWeb)', status: 'found' }]
    );

    assert(formatted.includes('الجواب المستخرج من المصدر'), 'Should include answer section');
    assert(formatted.includes('النص المستخرج من المصدر للمراجعة والتوثيق'), 'Should include extracted source section');
    assert(formatted.includes('121994'), 'Should include fatwa ID');
    assert(formatted.includes('https://www.islamweb.net/ar/fatwa/121994/'), 'Should include direct link');
  });

  await test('8. Retrieval engine reports unverified honestly when all sources fail', () => {
    const engine = new MizaRetrievalEngine();
    engine.serverOnline = true;
    const formatted = engine.formatAnswer(
      'سؤال غير موجود',
      { found: false },
      0,
      [
        { tier: 1, name: 'إسلام ويب', status: 'below_relevance_threshold' },
        { tier: 2, name: 'بحث جوجل', status: 'not_configured' },
        { tier: 3, name: 'Quran Foundation', status: 'no_results' },
        { tier: 4, name: 'Gemini', status: 'unavailable' }
      ]
    );
    assert(formatted.includes('لم نتمكن من التحقق من إجابة موثوقة'));
    assert(formatted.includes('غير مُعد'));
  });

  console.log(`\nUnit Tests Summary: ${passed} passed, ${failed} failed (total ${passed + failed})`);
  if (failed > 0) process.exit(1);
}

runTests();
