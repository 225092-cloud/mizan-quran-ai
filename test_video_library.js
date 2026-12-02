const assert = require('assert');
const { MizaVideoLibrary } = require('../js/video-library');
const { validateIslamicVideoCandidate } = require('../server/server');

// Minimal localStorage mock for Node test environment
const store = {};
global.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; }
};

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

  const lib = new MizaVideoLibrary();

  await test('1. All stored seed videos pass strict validation (Islamic educational, <=180s, real transcript, 5 grounded questions)', async () => {
    const eligible = await lib.discoverEligibleVideos();
    const status = lib.getCollectionStatus();
    assert.strictEqual(eligible.length, 3);
    assert.strictEqual(status.rejectedCount, 0);
    assert.strictEqual(status.targetCount, 200);
    assert.strictEqual(status.rotationCycleDays, 250);
    assert.strictEqual(status.shortfall, 197);
  });

  await test('2. Rejects songs, lofi music, nasheeds, comedy, and entertainment', () => {
    const music = {
      id: 'bad_1',
      title: 'lofi hip hop radio - beats to relax/study to',
      publisher: 'Lofi Girl',
      durationSeconds: 120,
      transcriptSource: 'https://example.com',
      transcriptText: 'music beats chill '.repeat(30),
      questions: []
    };
    const nasheed = {
      id: 'bad_2',
      title: 'Beautiful Islamic Nasheed Vocals Only',
      publisher: 'Nasheed Channel',
      durationSeconds: 120,
      transcriptSource: 'https://example.com',
      transcriptText: 'ya allah ya rahman '.repeat(30),
      questions: []
    };
    assert.strictEqual(lib.validateVideo(music).valid, false);
    assert.strictEqual(lib.validateVideo(nasheed).valid, false);
    assert.strictEqual(validateIslamicVideoCandidate({ title: 'Sia - Chandelier (Official Video)', durationSeconds: 180, transcriptText: 'x'.repeat(250), ytId: '2vjPBrBU-TM' }).valid, false);
  });

  await test('3. Rejects videos without transcript or with ungrounded title-only quiz questions', () => {
    const noTranscript = {
      id: 'no_tr',
      title: 'فضل صلاة الفجر',
      publisher: 'Trusted Source',
      durationSeconds: 120,
      embedUrl: 'https://www.youtube-nocookie.com/embed/abcdefghijk',
      questions: Array(5).fill({ question: 'q', options: ['a', 'b', 'c', 'd'], correctIndex: 0 })
    };
    const ungroundedQuiz = {
      id: 'ungrounded',
      title: 'فضل صلاة الفجر',
      publisher: 'Trusted Source',
      durationSeconds: 120,
      embedUrl: 'https://www.youtube-nocookie.com/embed/abcdefghijk',
      transcriptSource: 'https://yaqeeninstitute.org/watch',
      transcriptText: 'This video talks exclusively about waking up early for Fajr prayer and making dua before dawn. '.repeat(5),
      questions: Array(5).fill({
        question: 'سؤال مخترع؟',
        options: ['أ', 'ب', 'ج', 'د'],
        correctIndex: 0,
        transcriptExcerpt: 'fabricated quote not present in transcript at all'
      })
    };
    assert.strictEqual(lib.validateVideo(noTranscript).valid, false);
    assert.strictEqual(lib.validateVideo(ungroundedQuiz).valid, false);
  });

  await test('4. Rejects duplicate IDs and duplicate YouTube IDs safely during refreshLibrary', async () => {
    const dup = { ...lib.verifiedVideos[0], id: 'yaqeen_dup_id' }; // same embedUrl
    const res = await lib.refreshLibrary([dup]);
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.addedCount, 0);
    assert.strictEqual(res.totalPool, 3);
  });

  await test('5. Non-repeating rotation works across all available videos without crashing when < 200', async () => {
    const picked = new Set();
    for (let i = 0; i < 3; i++) {
      const v = await lib.selectDailyChallengeVideo();
      assert(!picked.has(v.id), `Repeated video ${v.id} before exhausting pool`);
      picked.add(v.id);
      lib.recordVideoCompletion(v.id, 5);
    }
    assert.strictEqual(picked.size, 3);
    // Next cycle should still succeed without crashing
    const nextCycle = await lib.selectDailyChallengeVideo();
    assert(nextCycle && nextCycle.id);
  });

  await test('6. Quiz session preserves 5 questions and 4/5 passing threshold', () => {
    const v = lib.verifiedVideos[0];
    const session = lib.prepareQuizForSession(v);
    assert.strictEqual(session.questions.length, 5);

    const fourCorrect = session.questions.map((q, idx) => (idx < 4 ? q.correctIndex : (q.correctIndex + 1) % 4));
    const threeCorrect = session.questions.map((q, idx) => (idx < 3 ? q.correctIndex : (q.correctIndex + 1) % 4));

    assert.strictEqual(lib.evaluateQuizSubmission(session, fourCorrect).passed, true);
    assert.strictEqual(lib.evaluateQuizSubmission(session, threeCorrect).passed, false);
  });

  console.log(`\nVideo Library Tests Summary: ${passed} passed, ${failed} failed (total ${passed + failed})\n`);

  // Print the 3 verified videos & their transcript-grounded quizzes
  console.log('=== VERIFIED VIDEOS & TRANSCRIPT-GROUNDED QUIZZES ===');
  for (const v of lib.verifiedVideos) {
    console.log(`\nVideo: ${v.title} (${v.englishTitle}) [${v.durationSeconds}s]`);
    console.log(`Transcript Source: ${v.transcriptSource}`);
    v.questions.forEach((q, i) => {
      console.log(`  Q${i + 1}: ${q.question}`);
      console.log(`     Answer: ${q.options[q.correctIndex]}`);
      console.log(`     Excerpt [${q.timestamp}]: "${q.transcriptExcerpt}"`);
    });
  }

  if (failed > 0) process.exit(1);
}

runTests();
