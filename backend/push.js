/**
 * Mizan Quran AI — Web Push module (separate from the main DB on purpose)
 * - Stores push subscriptions + the user's reminder intervals in its own SQLite file.
 * - A server-side timer sends due reminders even when the phone screen is locked / site closed.
 */
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const webpush = require('web-push');
const fetch = require('node-fetch');

const MIN_INTERVAL = 1;
const MAX_INTERVAL = 1440;

function clampInterval(v, fallback) {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(MAX_INTERVAL, Math.max(MIN_INTERVAL, n));
}

function createPush({ dbPath, vapid, sender = webpush.sendNotification.bind(webpush), ayahFetcher } = {}) {
  dbPath = dbPath || process.env.PUSH_DB_PATH || path.join(__dirname, 'data', 'push.db');
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      salawat_enabled INTEGER NOT NULL DEFAULT 0,
      salawat_interval_min INTEGER NOT NULL DEFAULT 15,
      salawat_next_at INTEGER NOT NULL DEFAULT 0,
      quran_enabled INTEGER NOT NULL DEFAULT 0,
      quran_interval_min INTEGER NOT NULL DEFAULT 3,
      quran_next_at INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  const configured = Boolean(vapid && vapid.publicKey && vapid.privateKey);
  if (configured) {
    webpush.setVapidDetails(vapid.subject || 'mailto:admin@example.com', vapid.publicKey, vapid.privateKey);
  }

  function upsert(sub, prefs, now = Date.now()) {
    const endpoint = sub && sub.endpoint;
    const p256dh = sub && sub.keys && sub.keys.p256dh;
    const auth = sub && sub.keys && sub.keys.auth;
    if (!endpoint || !p256dh || !auth || typeof endpoint !== 'string' || !/^https:\/\//.test(endpoint)) {
      throw new Error('invalid subscription');
    }
    const sEn = prefs.salawatEnabled ? 1 : 0;
    const qEn = prefs.quranEnabled ? 1 : 0;
    const sInt = clampInterval(prefs.salawatIntervalMin, 15);
    const qInt = clampInterval(prefs.quranIntervalMin, 3);
    const existing = db.prepare('SELECT * FROM push_subscriptions WHERE endpoint = ?').get(endpoint);
    // Keep the existing schedule when the interval is unchanged; otherwise restart from now.
    const sNext = existing && existing.salawat_interval_min === sInt && existing.salawat_enabled === sEn
      ? existing.salawat_next_at : now + sInt * 60000;
    const qNext = existing && existing.quran_interval_min === qInt && existing.quran_enabled === qEn
      ? existing.quran_next_at : now + qInt * 60000;
    db.prepare(`
      INSERT INTO push_subscriptions
        (endpoint,p256dh,auth,salawat_enabled,salawat_interval_min,salawat_next_at,quran_enabled,quran_interval_min,quran_next_at,fail_count,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,0,?,?)
      ON CONFLICT(endpoint) DO UPDATE SET
        p256dh=excluded.p256dh, auth=excluded.auth,
        salawat_enabled=excluded.salawat_enabled, salawat_interval_min=excluded.salawat_interval_min, salawat_next_at=excluded.salawat_next_at,
        quran_enabled=excluded.quran_enabled, quran_interval_min=excluded.quran_interval_min, quran_next_at=excluded.quran_next_at,
        fail_count=0, updated_at=excluded.updated_at
    `).run(endpoint, p256dh, auth, sEn, sInt, sNext, qEn, qInt, qNext, now, now);
  }

  function remove(endpoint) {
    db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);
  }

  async function defaultAyahFetcher() {
    const n = crypto.randomInt(1, 6237);
    const r = await fetch(`https://api.alquran.cloud/v1/ayah/${n}/quran-uthmani`, { timeout: 8000 });
    const j = await r.json();
    const d = j && j.data;
    if (!d || !d.text) return null;
    return { text: d.text, reference: `${d.surah.name} (${d.surah.number}:${d.numberInSurah})`, surah: d.surah.number, ayah: d.numberInSurah };
  }

  async function buildPayload(kind) {
    if (kind === 'salawat') {
      return { kind, tag: 'miza-salawat', title: 'ﷺ تذكير بالصلاة على النبي', body: 'صلّي على محمد ﷺ' };
    }
    let ayah = null;
    try { ayah = await (ayahFetcher || defaultAyahFetcher)(); } catch { ayah = null; }
    if (!ayah) return { kind, tag: 'miza-quran', title: '📖 آية وتدبر', body: 'حان وقت تذكيرك بآية من كتاب الله — افتح التطبيق.' };
    return {
      kind, tag: 'miza-quran',
      title: `📖 آية وتدبر — ${ayah.reference}`,
      body: `﴿${ayah.text}﴾`,
      url: `https://quran.com/${ayah.surah}/${ayah.ayah}`
    };
  }

  async function sendTo(row, kind) {
    const payload = JSON.stringify(await buildPayload(kind));
    try {
      await sender({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload, { TTL: 300, urgency: 'normal' });
      db.prepare('UPDATE push_subscriptions SET fail_count = 0 WHERE endpoint = ?').run(row.endpoint);
      return true;
    } catch (err) {
      const code = err && err.statusCode;
      if (code === 404 || code === 410) { remove(row.endpoint); return false; }
      const fails = row.fail_count + 1;
      if (fails >= 10) remove(row.endpoint);
      else db.prepare('UPDATE push_subscriptions SET fail_count = ? WHERE endpoint = ?').run(fails, row.endpoint);
      return false;
    }
  }

  async function tick(now = Date.now()) {
    if (!configured) return { sent: 0 };
    const rows = db.prepare(`
      SELECT * FROM push_subscriptions
      WHERE (salawat_enabled = 1 AND salawat_next_at <= ?) OR (quran_enabled = 1 AND quran_next_at <= ?)
    `).all(now, now);
    let sent = 0;
    for (const row of rows) {
      if (row.salawat_enabled && row.salawat_next_at <= now) {
        const step = row.salawat_interval_min * 60000;
        // advance past missed slots so we never burst-send after downtime
        const next = now + step - ((now - row.salawat_next_at) % step);
        db.prepare('UPDATE push_subscriptions SET salawat_next_at = ? WHERE endpoint = ?').run(next, row.endpoint);
        if (await sendTo(row, 'salawat')) sent++;
      }
      if (row.quran_enabled && row.quran_next_at <= now) {
        const step = row.quran_interval_min * 60000;
        const next = now + step - ((now - row.quran_next_at) % step);
        db.prepare('UPDATE push_subscriptions SET quran_next_at = ? WHERE endpoint = ?').run(next, row.endpoint);
        const fresh = db.prepare('SELECT * FROM push_subscriptions WHERE endpoint = ?').get(row.endpoint);
        if (fresh && await sendTo(fresh, 'quran')) sent++;
      }
    }
    return { sent };
  }

  let timer = null;
  function start(everyMs = 20000) {
    stop();
    timer = setInterval(() => { tick().catch(() => {}); }, everyMs);
    if (timer.unref) timer.unref();
  }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }

  function mount(app) {
    app.get('/api/push/public-key', (req, res) => {
      if (!configured) return res.status(503).json({ success: false, error: 'push_not_configured' });
      res.json({ success: true, publicKey: vapid.publicKey });
    });
    app.post('/api/push/subscribe', (req, res) => {
      if (!configured) return res.status(503).json({ success: false, error: 'push_not_configured' });
      try {
        const { subscription, prefs } = req.body || {};
        upsert(subscription, prefs || {});
        res.json({ success: true });
      } catch (e) {
        res.status(400).json({ success: false, error: e.message });
      }
    });
    app.post('/api/push/unsubscribe', (req, res) => {
      const endpoint = req.body && req.body.endpoint;
      if (typeof endpoint === 'string') remove(endpoint);
      res.json({ success: true });
    });
  }

  return { upsert, remove, tick, start, stop, mount, db, configured };
}

module.exports = { createPush };
