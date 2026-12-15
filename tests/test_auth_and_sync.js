/**
 * Automated Tests for Authentication, User Data Isolation, and Cross-Device Sync
 * Run with: node tests/test_auth_and_sync.js
 */

const assert = require('assert');
const http = require('http');

// Use in-memory SQLite database for isolated, repeatable tests
process.env.DB_PATH = ':memory:';

const { app, store } = require('../server/server');
const { MizaAuthSync } = require('../js/auth-sync');

function request(server, method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const payload = body !== null ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...headers
        }
      },
      (res) => {
        let raw = '';
        res.on('data', chunk => { raw += chunk; });
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(raw); } catch {}
          resolve({ status: res.statusCode, headers: res.headers, body: json, raw });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runTests() {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`✅ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`❌ FAIL: ${name}`);
      console.error('  ', err.stack || err.message);
      failed++;
    }
  }

  let userAToken = '';
  let userBToken = '';
  let userACookie = '';

  try {
    await test('1. Reject invalid registration inputs (short password / bad email)', async () => {
      const r1 = await request(server, 'POST', '/api/auth/register', {
        name: 'أحمد',
        email: 'not-an-email',
        password: 'password123'
      });
      assert.strictEqual(r1.status, 400);

      const r2 = await request(server, 'POST', '/api/auth/register', {
        name: 'أحمد',
        email: 'ahmed@example.com',
        password: '123'
      });
      assert.strictEqual(r2.status, 400);
    });

    await test('2. Register User A (unverified), block unverified login, verify via token, then login', async () => {
      const res = await request(server, 'POST', '/api/auth/register', {
        name: 'أحمد محمد',
        email: 'Ahmed@Example.com',
        password: 'securePassword1'
      });
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.requiresVerification, true);
      assert.strictEqual(res.body.user.email, 'ahmed@example.com');
      assert.strictEqual(res.body.user.name, 'أحمد محمد');
      assert.ok(!res.body.user.password_hash, 'Password hash must never be leaked');
      assert.ok(!res.body.token, 'Unverified account must not receive session token');

      // Unverified login must be rejected with 403 EMAIL_NOT_VERIFIED
      const unverifiedLogin = await request(server, 'POST', '/api/auth/login', {
        email: 'ahmed@example.com',
        password: 'securePassword1'
      });
      assert.strictEqual(unverifiedLogin.status, 403);
      assert.strictEqual(unverifiedLogin.body.code, 'EMAIL_NOT_VERIFIED');

      // Complete real verification via token generated in DB
      const regen = store.regenerateVerificationToken('ahmed@example.com');
      const verifyRes = await request(server, 'GET', `/api/auth/verify-email?token=${encodeURIComponent(regen.verificationToken)}`);
      assert.strictEqual(verifyRes.status, 302);
      assert.ok(verifyRes.headers.location.includes('verified=1'));

      // Now login succeeds and issues session token + HttpOnly cookie
      const loginRes = await request(server, 'POST', '/api/auth/login', {
        email: 'ahmed@example.com',
        password: 'securePassword1'
      });
      assert.strictEqual(loginRes.status, 200);
      assert.ok(loginRes.body.token);
      const setCookie = loginRes.headers['set-cookie'];
      assert.ok(Array.isArray(setCookie) && setCookie.some(c => c.includes('miza_session=') && c.includes('HttpOnly')));
      userAToken = loginRes.body.token;
      userACookie = setCookie[0].split(';')[0];
    });

    await test('3. Reject duplicate email registration with 409 Conflict', async () => {
      const res = await request(server, 'POST', '/api/auth/register', {
        name: 'مستخدم مكرر',
        email: 'ahmed@example.com',
        password: 'anotherPassword'
      });
      assert.strictEqual(res.status, 409);
    });

    await test('4. Reject wrong password on login and unauthenticated access to /api/user/state', async () => {
      const badLogin = await request(server, 'POST', '/api/auth/login', {
        email: 'ahmed@example.com',
        password: 'wrongPassword'
      });
      assert.strictEqual(badLogin.status, 401);

      const unauthState = await request(server, 'GET', '/api/user/state');
      assert.strictEqual(unauthState.status, 401);
    });

    await test('5. Save User A preferences, progress, and activities (Device 1)', async () => {
      const res = await request(
        server,
        'PUT',
        '/api/user/state',
        {
          replace: true,
          preferences: {
            themeMode: 'dark',
            fontSize: 34,
            readingMode: 'mushaf',
            reciter: 'ar.husary',
            prayerLocation: { city: 'الإسكندرية', country: 'مصر', lat: 31.2001, lng: 29.9187 }
          },
          progress: {
            currentSection: 'quran',
            currentTab: 'quran',
            currentSurahNumber: 18,
            currentAyahNumber: 10,
            tasbeehCount: 27,
            khatmahData: { targetDays: 30, completedPages: 120, totalPages: 604 },
            bookmarks: [{ surah: 18, ayah: 10, note: 'سورة الكهف' }]
          },
          activities: {
            prayerTrackerHistory: { '2026-12-09': { fajr: true, dhuhr: true } },
            aiChatHistory: [{ role: 'user', text: 'ما فضل سورة الكهف؟' }]
          }
        },
        { Cookie: userACookie }
      );
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.state.progress.currentSurahNumber, 18);
      assert.strictEqual(res.body.state.preferences.themeMode, 'dark');
    });

    await test('6. Register User B, verify email, and verify strict user data & chat isolation', async () => {
      const regB = await request(server, 'POST', '/api/auth/register', {
        name: 'سارة علي',
        email: 'sara@example.com',
        password: 'saraPassword1'
      });
      assert.strictEqual(regB.status, 201);
      const regenB = store.regenerateVerificationToken('sara@example.com');
      await request(server, 'GET', `/api/auth/verify-email?token=${encodeURIComponent(regenB.verificationToken)}`);
      const loginB = await request(server, 'POST', '/api/auth/login', {
        email: 'sara@example.com',
        password: 'saraPassword1'
      });
      assert.strictEqual(loginB.status, 200);
      userBToken = loginB.body.token;

      // Save distinct state & chat for User B
      await request(
        server,
        'PUT',
        '/api/user/state',
        {
          replace: true,
          preferences: { themeMode: 'light', fontSize: 24 },
          progress: { currentSurahNumber: 36, tasbeehCount: 5, bookmarks: [] },
          activities: { aiChatHistory: [{ role: 'user', text: 'سؤال خاص بسارة' }] }
        },
        { Authorization: `Bearer ${userBToken}` }
      );

      // Verify User B only sees User B's data & chat
      const stateB = await request(server, 'GET', '/api/user/state', null, {
        Authorization: `Bearer ${userBToken}`
      });
      assert.strictEqual(stateB.status, 200);
      assert.strictEqual(stateB.body.state.progress.currentSurahNumber, 36);
      assert.strictEqual(stateB.body.state.preferences.themeMode, 'light');

      const chatB = await request(server, 'GET', '/api/user/chat', null, {
        Authorization: `Bearer ${userBToken}`
      });
      assert.strictEqual(chatB.status, 200);
      assert.strictEqual(chatB.body.messages.length, 1);
      assert.strictEqual(chatB.body.messages[0].text, 'سؤال خاص بسارة');

      // Verify User A's data & chat were untouched by User B
      const stateA = await request(server, 'GET', '/api/user/state', null, {
        Authorization: `Bearer ${userAToken}`
      });
      assert.strictEqual(stateA.status, 200);
      assert.strictEqual(stateA.body.state.progress.currentSurahNumber, 18);
      assert.strictEqual(stateA.body.state.progress.khatmahData.completedPages, 120);
      assert.strictEqual(stateA.body.state.preferences.themeMode, 'dark');

      const chatA = await request(server, 'GET', '/api/user/chat', null, {
        Authorization: `Bearer ${userAToken}`
      });
      assert.strictEqual(chatA.status, 200);
      assert.strictEqual(chatA.body.messages.length, 1);
      assert.strictEqual(chatA.body.messages[0].text, 'ما فضل سورة الكهف؟');
    });

    await test('7. Cross-device continuity: User A logs in from Device 2 and continues where left off', async () => {
      const device2Login = await request(server, 'POST', '/api/auth/login', {
        email: 'ahmed@example.com',
        password: 'securePassword1'
      });
      assert.strictEqual(device2Login.status, 200);
      assert.strictEqual(device2Login.body.user.name, 'أحمد محمد');
      assert.strictEqual(device2Login.body.state.progress.currentSection, 'quran');
      assert.strictEqual(device2Login.body.state.progress.currentSurahNumber, 18);
      assert.strictEqual(device2Login.body.state.progress.currentAyahNumber, 10);
      assert.strictEqual(device2Login.body.state.progress.tasbeehCount, 27);
      assert.strictEqual(device2Login.body.state.progress.bookmarks.length, 1);
      assert.strictEqual(device2Login.body.state.activities.prayerTrackerHistory['2026-12-09'].fajr, true);
      assert.strictEqual(device2Login.body.state.activities.aiChatHistory[0].text, 'ما فضل سورة الكهف؟');
    });

    await test('8. Profile update & password change invalidates old password and accepts new password', async () => {
      const profRes = await request(
        server,
        'PUT',
        '/api/user/profile',
        {
          name: 'أحمد محمود',
          bio: 'أحفظ جزء عم',
          avatarColor: '#10b981',
          currentPassword: 'securePassword1',
          newPassword: 'newSecurePassword2'
        },
        { Authorization: `Bearer ${userAToken}` }
      );
      assert.strictEqual(profRes.status, 200);
      assert.strictEqual(profRes.body.user.name, 'أحمد محمود');
      assert.strictEqual(profRes.body.user.bio, 'أحفظ جزء عم');
      assert.strictEqual(profRes.body.user.avatarColor, '#10b981');

      const oldLogin = await request(server, 'POST', '/api/auth/login', {
        email: 'ahmed@example.com',
        password: 'securePassword1'
      });
      assert.strictEqual(oldLogin.status, 401);

      const newLogin = await request(server, 'POST', '/api/auth/login', {
        email: 'ahmed@example.com',
        password: 'newSecurePassword2'
      });
      assert.strictEqual(newLogin.status, 200);
    });

    await test('9. Logout revokes session token', async () => {
      const logoutRes = await request(server, 'POST', '/api/auth/logout', null, {
        Authorization: `Bearer ${userAToken}`
      });
      assert.strictEqual(logoutRes.status, 200);

      const afterLogout = await request(server, 'GET', '/api/auth/me', null, {
        Authorization: `Bearer ${userAToken}`
      });
      assert.strictEqual(afterLogout.status, 401);
    });

    await test('10. Frontend MizaAuthSync localStorage hydration & isolation', async () => {
      const storageMap = new Map();
      global.localStorage = {
        getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: (k) => storageMap.delete(k)
      };

      const syncClient = new MizaAuthSync();
      syncClient.applyRemoteStateToLocal({
        preferences: { themeMode: 'dark', fontSize: 32, readingMode: 'mushaf' },
        progress: { currentSurahNumber: 55, tasbeehCount: 19, bookmarks: [{ surah: 55, ayah: 13 }] },
        activities: { prayerTrackerHistory: { '2026-12-09': { asr: true } } }
      });

      assert.strictEqual(localStorage.getItem('miza_theme_mode'), 'dark');
      assert.strictEqual(JSON.parse(localStorage.getItem('miza_bookmarks')).length, 1);
      assert.strictEqual(JSON.parse(localStorage.getItem('miza_app_progress')).currentSurahNumber, 55);

      syncClient.clearUserLocalData();
      assert.strictEqual(localStorage.getItem('miza_theme_mode'), null);
      assert.strictEqual(localStorage.getItem('miza_bookmarks'), null);
      assert.strictEqual(localStorage.getItem('miza_app_progress'), null);
      delete global.localStorage;
    });

    await test('11. OAuth providers endpoint reports configuration without leaking secrets', async () => {
      const res = await request(server, 'GET', '/api/auth/providers');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(typeof res.body.google, 'boolean');
      assert.strictEqual(typeof res.body.microsoft, 'boolean');
    });

    await test('12. OAuth account linking: Google login links to existing verified email without duplicate user', async () => {
      // User A (ahmed@example.com) already exists from test 2
      const linkedUser = store.findOrCreateOAuthUser({
        provider: 'google',
        providerUserId: 'google-sub-12345',
        email: 'Ahmed@Example.com',
        emailVerified: true,
        name: 'أحمد جوجل'
      });
      assert.strictEqual(linkedUser.email, 'ahmed@example.com');
      assert.ok(store.getOAuthProvidersForUser(linkedUser.id).includes('google'));

      // Microsoft login with same verified email also links to the exact same user
      const linkedMs = store.findOrCreateOAuthUser({
        provider: 'microsoft',
        providerUserId: 'ms-oid-67890',
        email: 'ahmed@example.com',
        emailVerified: true,
        name: 'Ahmed MS'
      });
      assert.strictEqual(linkedMs.id, linkedUser.id);
      const providers = store.getOAuthProvidersForUser(linkedUser.id);
      assert.ok(providers.includes('google') && providers.includes('microsoft'));
    });

    await test('13. OAuth rejects unverified email to prevent account takeover', async () => {
      assert.throws(() => {
        store.findOrCreateOAuthUser({
          provider: 'google',
          providerUserId: 'google-unverified-999',
          email: 'ahmed@example.com',
          emailVerified: false,
          name: 'Attacker'
        });
      }, /غير موثق/);
    });

    await test('14. OAuth creates new user when email does not exist & rejects invalid callback state', async () => {
      const newOAuthUser = store.findOrCreateOAuthUser({
        provider: 'microsoft',
        providerUserId: 'ms-new-user-111',
        email: 'new.ms.user@outlook.com',
        emailVerified: true,
        name: 'خالد مايكروسوفت'
      });
      assert.strictEqual(newOAuthUser.email, 'new.ms.user@outlook.com');
      assert.strictEqual(newOAuthUser.name, 'خالد مايكروسوفت');

      // Invalid/missing state on callback redirects with auth_error
      const badCb = await request(server, 'GET', '/api/auth/google/callback?code=fake&state=invalid_state');
      assert.strictEqual(badCb.status, 302);
      assert.ok(badCb.headers.location.includes('auth_error='));
    });

    await test('15. Password reset token flow updates password & invalidates old password', async () => {
      const resetInfo = store.createPasswordResetToken('sara@example.com');
      assert.ok(resetInfo && resetInfo.resetToken);
      const resetRes = await request(server, 'POST', '/api/auth/reset-password', {
        token: resetInfo.resetToken,
        newPassword: 'saraResetPassword99'
      });
      assert.strictEqual(resetRes.status, 200);

      const oldLogin = await request(server, 'POST', '/api/auth/login', {
        email: 'sara@example.com',
        password: 'saraPassword1'
      });
      assert.strictEqual(oldLogin.status, 401);

      const newLogin = await request(server, 'POST', '/api/auth/login', {
        email: 'sara@example.com',
        password: 'saraResetPassword99'
      });
      assert.strictEqual(newLogin.status, 200);
    });

    await test('16. Quran Surah selection & AudioPlayer URL / stale-request verification', async () => {
      const fs = require('fs');
      const vm = require('vm');
      const sandbox = {
        window: {},
        console,
        Audio: class MockAudio {
          constructor() {
            this.attrs = {};
            this.listeners = {};
            this.playbackRate = 1;
          }
          addEventListener(ev, fn) { this.listeners[ev] = fn; }
          set src(v) { this.attrs.src = v; }
          get src() { return this.attrs.src || ''; }
          getAttribute(k) { return this.attrs[k] || null; }
          removeAttribute(k) { delete this.attrs[k]; }
          load() {}
          pause() {}
          play() { return Promise.resolve(); }
        }
      };
      sandbox.window = sandbox;
      vm.runInNewContext(fs.readFileSync(require('path').join(__dirname, '../js/quran-data.js'), 'utf8'), sandbox);
      vm.runInNewContext(fs.readFileSync(require('path').join(__dirname, '../js/audio-player.js'), 'utf8'), sandbox);

      const player = new sandbox.MizaAudioPlayer();
      assert.strictEqual(player.currentSurah, 1);

      // Select Surah Al-Baqarah (2) and press togglePlay() — must NOT play Al-Fatiha (001001.mp3)
      player.setSurah(2, 286, 1);
      player.togglePlay();
      assert.ok(player.audio.src.endsWith('002001.mp3'), `Expected 002001.mp3, got ${player.audio.src}`);

      // Select Surah Al-Ikhlas (112), Ayah 3
      player.setSurah(112, 4, 3);
      player.togglePlay();
      assert.ok(player.audio.src.endsWith('112003.mp3'), `Expected 112003.mp3, got ${player.audio.src}`);

      // Switch reciter while paused clears stale URL
      player.pause();
      player.setReciter('ar.husary');
      assert.strictEqual(player.getExpectedAudioUrl(112, 3).includes('Husary'), true);
      player.togglePlay();
      assert.ok(player.audio.src.includes('Husary') && player.audio.src.endsWith('112003.mp3'));
    });

    await test('17. 10-minute pre-prayer reminder calculation & deduplication across all 5 daily prayers', async () => {
      const { MizaPrayerQibla } = require('../js/prayer-qibla');
      const { MizaRemindersManager } = require('../js/reminders');

      const pq = new MizaPrayerQibla();
      pq.city = 'القاهرة';
      pq.timezone = 'Africa/Cairo';
      pq.timings = { Fajr: '05:05', Dhuhr: '12:00', Asr: '15:10', Maghrib: '17:30', Isha: '18:50' };

      const rm = new MizaRemindersManager(pq);
      assert.strictEqual(rm.computePrePrayerTime('05:05', 10), '04:55');
      assert.strictEqual(rm.computePrePrayerTime('12:00', 10), '11:50');
      assert.strictEqual(rm.computePrePrayerTime('00:05', 10), '23:55');

      const windows = rm.getUpcomingPrePrayerWindows();
      assert.strictEqual(windows.length, 5);
      assert.deepStrictEqual(
        windows.map(w => `${w.key}:${w.reminderTime}`),
        ['Fajr:04:55', 'Dhuhr:11:50', 'Asr:15:00', 'Maghrib:17:20', 'Isha:18:40']
      );
    });

    await test('18. Qibla bearing calculation for multiple geographic locations', async () => {
      const { MizaPrayerQibla } = require('../js/prayer-qibla');
      const pq = new MizaPrayerQibla();

      pq.lat = 30.0444; pq.lng = 31.2357; // Cairo -> SE (~136 deg)
      const cairoBearing = pq.calculateQiblaBearing();
      assert.ok(cairoBearing >= 130 && cairoBearing <= 142, `Cairo bearing was ${cairoBearing}`);

      pq.lat = 40.7128; pq.lng = -74.0060; // New York -> NE (~58 deg)
      const nyBearing = pq.calculateQiblaBearing();
      assert.ok(nyBearing >= 54 && nyBearing <= 63, `NY bearing was ${nyBearing}`);
    });
  } finally {
    server.close();
    store.close();
  }

  console.log(`\n========================================`);
  console.log(`AUTH & SYNC RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL ${passed + failed})`);
  console.log(`========================================`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
