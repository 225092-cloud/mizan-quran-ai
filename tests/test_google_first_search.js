/**
 * Acceptance tests for Google-first primary search, relevance validation,
 * snippet vs full-fatwa distinction, and IslamWeb/existing-source fallbacks.
 * Run with: node --max-old-space-size=256 tests/test_google_first_search.js
 */
const assert = require('assert');
const rp = require('../server/retrieval-pipeline');
const { MizaRetrievalEngine } = require('../js/retrieval-engine');

async function run() {
  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      passed++;
      console.log(`✅ PASS: ${name}`);
    } catch (err) {
      failed++;
      console.error(`❌ FAIL: ${name}\n   ${err.message}`);
    }
  }

  // Scenario 1: Straightforward religious question ("What is the Islamic ruling on wearing a headscarf?")
  await test('Scenario 1: Straightforward headscarf question searches Google first and accepts relevant ruling', async () => {
    const callOrder = [];
    const res = await rp.executeRetrievalPipeline('What is the Islamic ruling on wearing a headscarf?', {
      geminiApiKey: 'test-key',
      providers: {
        searchGoogleGrounding: async (analysis) => {
          callOrder.push('google_grounding');
          assert.strictEqual(analysis.rawQuery, 'What is the Islamic ruling on wearing a headscarf?');
          assert.strictEqual(analysis.language, 'en');
          assert.strictEqual(analysis.contentType, 'fiqh_ruling');
          return {
            success: true,
            model: 'gemini-2.5-flash',
            answer: 'ارتداء الحجاب الشرعي (غطاء الرأس) فرض عين على المرأة المسلمة البالغة عند جمهور الفقهاء وبنص القرآن الكريم.',
            sources: [
              {
                title: 'Ruling on wearing a niqab with a hijab that is open at the front',
                link: 'https://islamqa.info/en/answers/99999',
                snippet: 'Wearing a niqab with an open-front hijab is discussed here.',
                isTrustedDomain: true,
                extractionStatus: 'grounding_reference',
                evidenceKind: 'snippet'
              },
              {
                title: 'Islamic ruling on wearing a headscarf (hijab)',
                link: 'https://islamqa.info/en/answers/13998',
                snippet: 'Wearing the headscarf (hijab) is obligatory for adult Muslim women.',
                content: 'Wearing the headscarf (hijab) covering the hair and neck is obligatory according to the Quran (24:31) and Sunnah.',
                isTrustedDomain: true,
                extractionStatus: 'extracted',
                evidenceKind: 'full_fatwa'
              }
            ]
          };
        },
        searchIslamWeb: async () => {
          callOrder.push('islamweb');
          return { success: false, results: [] };
        }
      }
    });

    assert.strictEqual(callOrder[0], 'google_grounding', 'Google must be searched first');
    assert(!callOrder.includes('islamweb'), 'Should not fall back to IslamWeb when Google returned relevant evidence');
    assert.strictEqual(res.verified, true);
    assert.strictEqual(res.selectedProvider, 'google_grounding');
    assert.strictEqual(res.verifiedItems.length, 1, 'Should filter out the niqab-open-front result and keep only the direct headscarf fatwa');
    assert.strictEqual(res.verifiedItems[0].link, 'https://islamqa.info/en/answers/13998');
  });

  // Scenario 2: Question that could be confused with a related but different topic
  await test('Scenario 2: Rejects niqab-with-open-front-hijab fatwa for general headscarf question', () => {
    const analysis = rp.understandQuestion('What is the Islamic ruling on wearing a headscarf?');
    const narrowSubcase = rp.scoreCandidateMultiSignal(analysis, {
      title: 'Ruling on wearing a niqab with a hijab that is open at the front',
      snippet: 'She asks about wearing a niqab while the hijab is open at the front.',
      content: 'If a woman wears a niqab with an open-front hijab...',
      extractionStatus: 'extracted'
    });
    assert.strictEqual(narrowSubcase.disqualified, true, 'Narrow open-front niqab subcase must be disqualified');
    assert(narrowSubcase.disqualifyReason.includes('off_topic_narrow_subcase'), `Unexpected reason: ${narrowSubcase.disqualifyReason}`);

    // Arabic equivalent as well
    const arAnalysis = rp.understandQuestion('ما حكم لبس الحجاب؟');
    const arNarrow = rp.scoreCandidateMultiSignal(arAnalysis, {
      title: 'حكم لبس النقاب مع حجاب مفتوح من الأمام',
      snippet: 'تسأل عن لبس النقاب مع حجاب مفتوح من الأمام',
      content: 'إذا لبست المرأة النقاب مع حجاب مفتوح...',
      extractionStatus: 'extracted'
    });
    assert.strictEqual(arNarrow.disqualified, true, 'Arabic narrow open-front niqab subcase must be disqualified');
  });

  // Scenario 3: Google returns relevant results (snippets) but NO direct answer
  await test('Scenario 3: Google returns relevant snippet without direct answer and UI labels it as snippet (not full fatwa)', async () => {
    const res = await rp.executeRetrievalPipeline('ما حكم تأخير صلاة الفجر عن وقتها؟', {
      googleCseKey: 'test-key',
      googleCseCx: 'test-cx',
      providers: {
        searchGoogleCse: async () => ({
          success: true,
          directAnswer: null,
          results: [
            {
              title: 'حكم تأخير صلاة الفجر عن وقتها',
              link: 'https://www.islamweb.net/ar/fatwa/121994',
              snippet: 'تعمد تأخير صلاة الفجر حتى يخرج وقتها كبيرة من الكبائر.',
              content: '',
              publisher: 'إسلام ويب (IslamWeb)',
              sourceType: 'fatwa',
              evidenceKind: 'snippet',
              extractionStatus: 'snippet_only',
              isTrustedDomain: true
            }
          ]
        }),
        searchIslamWeb: async () => {
          throw new Error('Should not hit IslamWeb when Google returned relevant snippet');
        }
      }
    });

    assert.strictEqual(res.verified, true);
    assert.strictEqual(res.selectedProvider, 'google_cse');
    assert.strictEqual(res.synthesis, null, 'Should not fabricate direct answer when Google returned none');
    assert.strictEqual(res.citations[0].evidenceKind, 'snippet');

    const engine = new MizaRetrievalEngine();
    const formatted = engine.formatUnifiedPipelineResult('ما حكم تأخير صلاة الفجر عن وقتها؟', res);
    assert(formatted.includes('مقتطفات البحث (ليست فتوى كاملة'), 'Must clearly distinguish snippet from full fatwa');
    assert(formatted.includes('https://www.islamweb.net/ar/fatwa/121994'));
  });

  // Scenario 4 & 5: Google returns no sufficiently relevant results -> falls back to IslamWeb
  await test('Scenario 4 & 5: Google returns unrelated results -> rejects them and falls back to IslamWeb', async () => {
    const callOrder = [];
    const res = await rp.executeRetrievalPipeline('ما حكم تأخير صلاة الفجر عن وقتها؟', {
      geminiApiKey: 'test-key',
      providers: {
        searchGoogleGrounding: async () => {
          callOrder.push('google_grounding');
          return {
            success: true,
            model: 'gemini-2.5-flash',
            answer: 'نتيجة غير مرتبطة',
            sources: [
              {
                title: 'حكم استعمال بذور الخشخاش في المعجنات',
                link: 'https://www.islamweb.net/ar/fatwa/999',
                snippet: 'بذور الخشخاش في المخبوزات',
                isTrustedDomain: true,
                extractionStatus: 'grounding_reference'
              }
            ]
          };
        },
        searchIslamWeb: async () => {
          callOrder.push('islamweb');
          return {
            success: true,
            results: [
              {
                fatwaId: '121994',
                title: 'حكم تأخير صلاة الصبح',
                link: 'https://www.islamweb.net/ar/fatwa/121994',
                content: 'تعمد تأخير صلاة الفجر حتى يخرج وقتها كبيرة من أكبر الكبائر ولا يجوز.',
                publisher: 'إسلام ويب (IslamWeb)',
                sourceType: 'fatwa',
                extractionStatus: 'extracted'
              }
            ]
          };
        }
      }
    });

    assert.deepStrictEqual(callOrder, ['google_grounding', 'islamweb']);
    assert.strictEqual(res.verified, true);
    assert.strictEqual(res.selectedProvider, 'islamweb');
    assert.strictEqual(res.citations[0].fatwaId, '121994');
    assert.strictEqual(res.citations[0].evidenceKind, 'full_fatwa');
  });

  // Scenario 6: Sources disagree or provide insufficient evidence
  await test('Scenario 6: Insufficient evidence abstains honestly and never returns unrelated fatwa', async () => {
    const callOrder = [];
    const res = await rp.executeRetrievalPipeline('ما حكم مسألة غير موجودة xyz778899؟', {
      geminiApiKey: 'test-key',
      providers: {
        searchGoogleGrounding: async () => {
          callOrder.push('google_grounding');
          return { success: false, reason: 'no_relevant_results', sources: [] };
        },
        searchIslamWeb: async () => {
          callOrder.push('islamweb');
          return { success: false, reason: 'below_relevance_threshold', results: [] };
        },
        searchQuran: async () => {
          callOrder.push('quran_fallback');
          return [];
        }
      }
    });

    assert.deepStrictEqual(callOrder, ['google_grounding', 'islamweb', 'quran_fallback']);
    assert.strictEqual(res.verified, false);
    assert.strictEqual(res.supportStatus, 'insufficient');
    assert.strictEqual(res.citations.length, 0);

    const engine = new MizaRetrievalEngine();
    engine.serverOnline = true;
    const formatted = engine.formatUnifiedPipelineResult('ما حكم مسألة غير موجودة xyz778899؟', res);
    assert(formatted.includes('لم نتمكن من التحقق من إجابة موثوقة'));
  });

  console.log(`\n========================================`);
  console.log(`GOOGLE-FIRST ACCEPTANCE RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL ${passed + failed})`);
  console.log(`========================================`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
