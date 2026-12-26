/**
 * Tests for clickable in-app related questions vs external source links.
 * Run with: node --max-old-space-size=256 tests/test_related_questions.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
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

  await test('1. extractRelatedQuestions deduplicates, excludes current question, and caps at 4', () => {
    const analysis = rp.understandQuestion('What is the ruling on love in Islam?');
    const verifiedItems = [
      { title: 'What is the ruling on love in Islam?', sourceType: 'fatwa' },
      { title: 'Can a girl be held accountable for loving someone?', sourceType: 'fatwa' },
      { title: 'Is it permissible to pray to marry someone she loves?', sourceType: 'fatwa' },
      { title: 'What is the ruling on talking to the opposite sex?', sourceType: 'fatwa' },
      { title: 'Can a girl be held accountable for loving someone?', sourceType: 'fatwa' }, // duplicate
      { title: 'What are the Islamic guidelines for marriage proposals?', sourceType: 'fatwa' },
      { title: 'Extra fifth question that should be capped out?', sourceType: 'fatwa' }
    ];
    const related = rp.extractRelatedQuestions(analysis, verifiedItems, null, 4);
    assert.deepStrictEqual(related, [
      'Can a girl be held accountable for loving someone?',
      'Is it permissible to pray to marry someone she loves?',
      'What is the ruling on talking to the opposite sex?',
      'What are the Islamic guidelines for marriage proposals?'
    ]);
  });

  await test('2. formatUnifiedPipelineResult renders related questions as ask: links while preserving https source links', () => {
    const engine = new MizaRetrievalEngine();
    const md = engine.formatUnifiedPipelineResult('What is the ruling on love?', {
      verified: true,
      quran: [],
      verifiedItems: [
        {
          title: 'Primary Fatwa',
          link: 'https://www.islamweb.net/en/fatwa/100',
          content: 'Full extracted content about the primary question.',
          publisher: 'إسلام ويب (IslamWeb)',
          sourceType: 'fatwa',
          evidenceKind: 'full_fatwa'
        }
      ],
      citations: [
        {
          type: 'fatwa',
          evidenceKind: 'full_fatwa',
          title: 'Primary Fatwa',
          publisher: 'إسلام ويب (IslamWeb)',
          url: 'https://www.islamweb.net/en/fatwa/100'
        }
      ],
      relatedQuestions: [
        'Can a girl be held accountable for loving someone?',
        'Is it permissible to pray to marry someone she loves?',
        'What is the ruling on talking to the opposite sex?'
      ]
    });

    assert(md.includes('[Primary Fatwa](https://www.islamweb.net/en/fatwa/100)'), 'Source link must remain an external URL');
    assert(md.includes('](ask:Can%20a%20girl%20be%20held%20accountable%20for%20loving%20someone%3F)'), 'Related Q1 must use ask: scheme');
    assert(md.includes('](ask:Is%20it%20permissible%20to%20pray%20to%20marry%20someone%20she%20loves%3F)'), 'Related Q2 must use ask: scheme');
    assert(md.includes('](ask:What%20is%20the%20ruling%20on%20talking%20to%20the%20opposite%20sex%3F)'), 'Related Q3 must use ask: scheme');
  });

  await test('3. app.js renders ask: links as .related-question-btn buttons and leaves https links as <a> tags', () => {
    const appSource = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8');
    // Extract escapeHtmlAttr and formatMarkdownText for isolated execution
    const fnStart = appSource.indexOf('function escapeHtmlAttr(str)');
    const fnEnd = appSource.indexOf('elements.aiChatSendBtn?.addEventListener');
    assert(fnStart > 0 && fnEnd > fnStart, 'Could not locate formatMarkdownText in js/app.js');

    const snippet = appSource.slice(fnStart, fnEnd);
    const formatMarkdownText = new Function(`${snippet}; return formatMarkdownText;`)();

    const html = formatMarkdownText(
      '- [Primary Source](https://www.islamweb.net/en/fatwa/100)\n' +
      '- [Can a girl be held accountable for loving someone?](ask:Can%20a%20girl%20be%20held%20accountable%20for%20loving%20someone%3F)'
    );

    assert(
      html.includes('<a href="https://www.islamweb.net/en/fatwa/100" target="_blank" rel="noopener noreferrer"'),
      'Source link must still be an external <a> tag'
    );
    assert(
      html.includes('<button type="button" class="related-question-btn') &&
      html.includes('data-prompt="Can%20a%20girl%20be%20held%20accountable%20for%20loving%20someone%3F"'),
      'Related question must be rendered as an in-app button with encoded data-prompt'
    );
    assert(!html.includes('href="ask:'), 'ask: scheme must never leak as an href');
  });

  await test('4. Clicking each of the 3 related questions submits the EXACT clicked question to sendUserAIMessage without redirecting', () => {
    const appSource = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8');
    const handlerStart = appSource.indexOf('elements.aiChatMessages?.addEventListener(\'click\'');
    const handlerEnd = appSource.indexOf('// SEMANTIC & EMOTION SEARCH');
    assert(handlerStart > 0 && handlerEnd > handlerStart, 'Could not locate click handler in js/app.js');

    const handlerCode = appSource.slice(handlerStart, handlerEnd);
    let registeredHandler = null;
    const sentPrompts = [];

    const mockElements = {
      aiChatMessages: {
        addEventListener: (evt, fn) => {
          if (evt === 'click') registeredHandler = fn;
        }
      }
    };
    const sendUserAIMessage = (q) => sentPrompts.push(q);

    new Function('elements', 'sendUserAIMessage', handlerCode)(mockElements, sendUserAIMessage);
    assert(typeof registeredHandler === 'function', 'Click handler must be registered');

    const questions = [
      'Can a girl be held accountable for loving someone?',
      'Is it permissible to pray to marry someone she loves?',
      'What is the ruling on talking to the opposite sex?'
    ];

    for (const q of questions) {
      let prevented = false;
      let stopped = false;
      registeredHandler({
        preventDefault: () => { prevented = true; },
        stopPropagation: () => { stopped = true; },
        target: {
          closest: (sel) => sel === '.related-question-btn'
            ? { getAttribute: (name) => name === 'data-prompt' ? encodeURIComponent(q) : null, textContent: q }
            : null
        }
      });
      assert.strictEqual(prevented, true, `Must preventDefault for: ${q}`);
      assert.strictEqual(stopped, true, `Must stopPropagation for: ${q}`);
    }

    assert.deepStrictEqual(sentPrompts, questions, 'Each click must send the exact clicked question');

    // Clicking an external source <a> link must NOT trigger sendUserAIMessage
    let linkPrevented = false;
    registeredHandler({
      preventDefault: () => { linkPrevented = true; },
      stopPropagation: () => {},
      target: {
        closest: () => null // neither .related-question-btn nor .retry-ai-msg-btn
      }
    });
    assert.strictEqual(linkPrevented, false, 'External source links must not be intercepted');
    assert.strictEqual(sentPrompts.length, 3, 'External source link click must not submit a chat message');
  });

  console.log(`\n========================================`);
  console.log(`RELATED QUESTIONS RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL ${passed + failed})`);
  console.log(`========================================`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
