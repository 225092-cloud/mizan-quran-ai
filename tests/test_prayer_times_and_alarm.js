const assert = require('assert');
const fs = require('fs');
const path = require('path');

// Minimal browser globals for Node testing
const store = {};
global.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; }
};
global.window = global;
global.Audio = class { constructor() { this.loop = false; this.preload = ''; this.src = ''; } pause() {} };

const { MizaPrayerQibla } = require('../js/prayer-qibla');
require('../js/fajr-alarm');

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

  await test('1. cleanTimeString strips timezone suffixes like (EET) and normalizes HH:mm', () => {
    const pq = new MizaPrayerQibla();
    assert.strictEqual(pq.cleanTimeString('05:01 (EET)'), '05:01');
    assert.strictEqual(pq.cleanTimeString('5:01'), '05:01');
    assert.strictEqual(pq.cleanTimeString('14:36 (+03)'), '14:36');
  });

  await test('2. Egypt location defaults to Cairo, Africa/Cairo timezone, method=5, school=0', () => {
    const pq = new MizaPrayerQibla();
    assert.strictEqual(pq.city, 'القاهرة');
    assert.strictEqual(pq.timezone, 'Africa/Cairo');
    assert.strictEqual(pq.method, 5);
    assert.strictEqual(pq.school, 0);
  });

  await test('3. API failure sets timings=null and lastError (never fabricates 04:35)', async () => {
    const pq = new MizaPrayerQibla();
    const origFetch = global.fetch;
    global.fetch = async () => { throw new Error('Simulated network failure'); };
    const res = await pq.fetchTimings(30.0444, 31.2357, 'القاهرة');
    global.fetch = origFetch;
    assert.strictEqual(res, null);
    assert.strictEqual(pq.timings, null);
    assert(pq.lastError && pq.lastError.length > 10);
  });

  await test('4. Fajr alarm syncs automatically with fetched Fajr time for exact / -15m / -30m and respects custom', () => {
    const alarm = new global.MizaFajrAlarm({});
    alarm.setAlarmTime('05:01', 'exact');
    assert.strictEqual(alarm.syncWithFajrTime('05:01'), '05:01');
    alarm.setAlarmTime('05:01', 'before_15');
    assert.strictEqual(alarm.syncWithFajrTime('05:01'), '04:46');
    alarm.setAlarmTime('05:01', 'before_30');
    assert.strictEqual(alarm.syncWithFajrTime('05:01'), '04:31');
    alarm.setAlarmTime('04:20', 'custom');
    assert.strictEqual(alarm.syncWithFajrTime('05:01'), '04:20');
  });

  await test('5. Video option removed from Fajr alarm flow while Prayer Rug Camera Challenge is preserved', async () => {
    const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
    assert(!html.includes('id="start-video-challenge-btn"'), 'Video challenge button must be removed');
    assert(!html.includes('id="switch-to-video-from-photo-btn"'), 'Switch-to-video button must be removed');
    assert(html.includes('id="start-photo-challenge-btn"'), 'Prayer rug photo challenge button must remain');
    assert(html.includes('id="prayer-rug-camera-stream"'), 'Camera stream element must remain');
    assert(html.includes('id="trigger-camera-capture-btn"'), 'Camera capture button must remain');
    assert(html.includes('id="verify-prayer-rug-btn"'), 'Verify prayer rug button must remain');

    const alarm = new global.MizaFajrAlarm({});
    let threw = false;
    try {
      await alarm.startVideoChallenge();
    } catch (e) {
      threw = true;
    }
    assert.strictEqual(threw, true, 'startVideoChallenge must be disabled');
  });

  await test('6. Prayer rug verification rejects dark/flat/non-rug photos, resumes alarm, and offers retake', async () => {
    const alarm = new global.MizaFajrAlarm({});
    let resumedCount = 0;
    let stoppedCount = 0;
    alarm.resumeAlarmAudio = () => { resumedCount++; };
    alarm.stopAlarm = () => { stoppedCount++; };

    // Helper to mock document.createElement('canvas') returning custom RGBA pixels
    const makePixelBuffer = (fn) => {
      const buf = new Uint8ClampedArray(160 * 120 * 4);
      for (let y = 0; y < 120; y++) {
        for (let x = 0; x < 160; x++) {
          const idx = (y * 160 + x) * 4;
          const [r, g, b] = fn(x, y);
          buf[idx] = r; buf[idx + 1] = g; buf[idx + 2] = b; buf[idx + 3] = 255;
        }
      }
      return buf;
    };

    const origDoc = global.document;
    let currentBuf = makePixelBuffer(() => [5, 5, 5]); // pitch dark
    global.document = {
      createElement: () => ({
        width: 160,
        height: 120,
        getContext: () => ({
          drawImage: () => {},
          getImageData: () => ({ data: currentBuf })
        }),
        toDataURL: () => 'data:image/jpeg;base64,ZmFrZQ=='
      })
    };

    try {
      // A. Dark photo -> rejected + alarm resumed
      const darkRes = await alarm.verifyPrayerRugImage({ src: 'data:image/jpeg;base64,ZmFrZQ==' });
      assert.strictEqual(darkRes.verified, false);
      assert.strictEqual(darkRes.allowRetake, true);
      assert.strictEqual(darkRes.alarmResumed, true);

      // B. Flat wall -> rejected + alarm resumed
      currentBuf = makePixelBuffer((x, y) => [200, 198, 195]);
      const wallRes = await alarm.verifyPrayerRugImage({ src: 'data:image/jpeg;base64,ZmFrZQ==' });
      assert.strictEqual(wallRes.verified, false);
      assert.strictEqual(wallRes.alarmResumed, true);

      // C. Textured patterned photo, but Vision AI says NOT a prayer rug (e.g. desk/keyboard) -> rejected + alarm resumed
      currentBuf = makePixelBuffer((x, y) => {
        const symX = Math.min(x, 159 - x);
        return ((symX + y) % 6 < 3) ? [210, 60, 60] : [30, 100, 60];
      });
      alarm.verifyWithVisionAI = async () => ({
        visionAvailable: true,
        isPrayerRug: false,
        confidence: 0.92,
        detectedObject: 'wooden desk and keyboard',
        reasonArabic: 'الصورة تُظهر مكتباً ولوحة مفاتيح وليست سجادة صلاة'
      });
      const visionReject = await alarm.verifyPrayerRugImage({ src: 'data:image/jpeg;base64,ZmFrZQ==' });
      assert.strictEqual(visionReject.verified, false);
      assert.strictEqual(visionReject.allowRetake, true);
      assert.strictEqual(visionReject.alarmResumed, true);
      assert.strictEqual(resumedCount, 3);
      assert.strictEqual(stoppedCount, 0);

      // D. Vision AI confirms prayer rug -> verified + alarm stopped
      alarm.verifyWithVisionAI = async () => ({
        visionAvailable: true,
        isPrayerRug: true,
        confidence: 0.96,
        detectedObject: 'Islamic prayer rug',
        reasonArabic: 'تم رصد سجادة صلاة'
      });
      const visionPass = await alarm.verifyPrayerRugImage({ src: 'data:image/jpeg;base64,ZmFrZQ==' });
      assert.strictEqual(visionPass.verified, true);
      assert.strictEqual(stoppedCount, 1);
    } finally {
      global.document = origDoc;
    }
  });

  // Live AlAdhan API test (only runs when network is available)
  if (process.env.RUN_LIVE_API === '1') {
    await test('6. LIVE AlAdhan API returns accurate Cairo prayer times for today (Africa/Cairo, method=5, school=0)', async () => {
      const pq = new MizaPrayerQibla();
      const timings = await pq.fetchTimings(30.0444, 31.2357, 'القاهرة');
      assert(timings, 'Expected live timings from AlAdhan API');
      console.log('   Live Cairo Timings:', JSON.stringify(timings), '| TZ:', pq.timezone, '| Date:', pq.lastFetchedDate);
      assert.strictEqual(pq.timezone, 'Africa/Cairo');
      assert(/^\d{2}:\d{2}$/.test(timings.Fajr), `Invalid Fajr format: ${timings.Fajr}`);
      assert(/^\d{2}:\d{2}$/.test(timings.Sunrise));
      assert(/^\d{2}:\d{2}$/.test(timings.Dhuhr));
      assert(/^\d{2}:\d{2}$/.test(timings.Asr));
      assert(/^\d{2}:\d{2}$/.test(timings.Maghrib));
      assert(/^\d{2}:\d{2}$/.test(timings.Isha));

      const status = pq.computeNextPrayerStatus(new Date());
      assert(status && status.countdown && /^\d{2}:\d{2}:\d{2}$/.test(status.countdown));
      console.log('   Next Prayer:', status.nextPrayerName, '| Countdown:', status.countdown);

      const alarm = new global.MizaFajrAlarm({});
      alarm.setAlarmTime(timings.Fajr, 'exact');
      assert.strictEqual(alarm.syncWithFajrTime(timings.Fajr), timings.Fajr);
    });
  }

  console.log(`\nPrayer Times & Alarm Tests Summary: ${passed} passed, ${failed} failed (total ${passed + failed})`);
  if (failed > 0) process.exit(1);
}

runTests();
