/**
 * Mizan Quran AI — Database & Authentication Store (SQLite via node:sqlite)
 *
 * Provides:
 * - Persistent user accounts (email + scrypt-hashed password)
 * - Secure session tokens (SHA-256 hashed in DB, 30-day TTL)
 * - Strict per-user data isolation for profile, preferences, progress, and activities
 */

const { DatabaseSync } = require('node:sqlite');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string' || !storedHash.includes(':')) {
    return false;
  }
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function safeParseJson(raw, fallback = {}) {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    bio: row.bio || '',
    avatarColor: row.avatar_color || '#f59e0b',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at || null
  };
}

function createDatabase(dbPath = process.env.DB_PATH || path.join(__dirname, 'data', 'mizan.db')) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL DEFAULT '#f59e0b',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_agent TEXT,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS user_state (
      user_id TEXT PRIMARY KEY,
      preferences_json TEXT NOT NULL DEFAULT '{}',
      progress_json TEXT NOT NULL DEFAULT '{}',
      activities_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS islamic_knowledge (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      original_text TEXT NOT NULL,
      normalized_text TEXT NOT NULL,
      source_name TEXT NOT NULL,
      reference TEXT NOT NULL,
      url TEXT NOT NULL DEFAULT '',
      authenticity_grade TEXT NOT NULL DEFAULT '',
      reliability_score REAL NOT NULL DEFAULT 0.85,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      content_hash TEXT NOT NULL UNIQUE,
      is_verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ik_category ON islamic_knowledge(category);
    CREATE INDEX IF NOT EXISTS idx_ik_reliability ON islamic_knowledge(reliability_score DESC);
    CREATE INDEX IF NOT EXISTS idx_ik_verified ON islamic_knowledge(is_verified);

    CREATE TABLE IF NOT EXISTS oauth_accounts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      provider_user_id TEXT NOT NULL,
      email TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(provider, provider_user_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_oauth_user_id ON oauth_accounts(user_id);

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      role TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_chat_messages_user_seq ON chat_messages(user_id, seq);
  `);

  // Safe migration for email verification & password reset columns on existing users table
  const userCols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  if (!userCols.includes('email_verified')) {
    db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1;');
  }
  if (!userCols.includes('verification_token_hash')) {
    db.exec('ALTER TABLE users ADD COLUMN verification_token_hash TEXT;');
  }
  if (!userCols.includes('verification_expires_at')) {
    db.exec('ALTER TABLE users ADD COLUMN verification_expires_at TEXT;');
  }
  if (!userCols.includes('reset_token_hash')) {
    db.exec('ALTER TABLE users ADD COLUMN reset_token_hash TEXT;');
  }
  if (!userCols.includes('reset_expires_at')) {
    db.exec('ALTER TABLE users ADD COLUMN reset_expires_at TEXT;');
  }

  function createUser({ name, email, password, initialState = null }) {
    const cleanEmail = normalizeEmail(email);
    const cleanName = String(name || '').trim();

    if (!cleanName || cleanName.length < 2) {
      const err = new Error('الاسم مطلوب ويجب أن يكون حرفين على الأقل.');
      err.status = 400;
      throw err;
    }
    if (!isValidEmail(cleanEmail)) {
      const err = new Error('صيغة البريد الإلكتروني غير صحيحة.');
      err.status = 400;
      throw err;
    }
    if (typeof password !== 'string' || password.length < 6) {
      const err = new Error('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
      err.status = 400;
      throw err;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      const err = new Error('هذا البريد الإلكتروني مسجل بالفعل.');
      err.status = 409;
      throw err;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const userId = crypto.randomUUID();
    const passwordHash = hashPassword(password);
    const verificationToken = crypto.randomBytes(24).toString('hex');
    const verificationTokenHash = hashToken(verificationToken);
    const verificationExpiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

    const prefs = initialState && typeof initialState.preferences === 'object' ? initialState.preferences : {};
    const prog = initialState && typeof initialState.progress === 'object' ? initialState.progress : {};
    const acts = initialState && typeof initialState.activities === 'object' ? initialState.activities : {};

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO users (
          id, email, name, password_hash, bio, avatar_color,
          email_verified, verification_token_hash, verification_expires_at,
          created_at, updated_at, last_login_at
        )
        VALUES (?, ?, ?, ?, '', '#f59e0b', 0, ?, ?, ?, ?, NULL)
      `).run(userId, cleanEmail, cleanName, passwordHash, verificationTokenHash, verificationExpiresAt, nowIso, nowIso);

      db.prepare(`
        INSERT INTO user_state (user_id, preferences_json, progress_json, activities_json, updated_at, version)
        VALUES (?, ?, ?, ?, ?, 1)
      `).run(userId, JSON.stringify(prefs), JSON.stringify(prog), JSON.stringify(acts), nowIso);

      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const user = sanitizeUser(row);
    user.emailVerified = false;
    return { user, verificationToken, verificationExpiresAt };
  }

  function authenticateUser({ email, password }) {
    const cleanEmail = normalizeEmail(email);
    if (!isValidEmail(cleanEmail) || typeof password !== 'string' || !password) {
      const err = new Error('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
      err.status = 400;
      throw err;
    }

    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
    if (!row || !verifyPassword(password, row.password_hash)) {
      const err = new Error('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
      err.status = 401;
      throw err;
    }
    if (row.email_verified === 0) {
      const err = new Error('يرجى تأكيد بريدك الإلكتروني أولاً عبر رابط التحقق المرسل إليك.');
      err.status = 403;
      err.code = 'EMAIL_NOT_VERIFIED';
      throw err;
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').run(now, now, row.id);
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(row.id);
    return sanitizeUser(updated);
  }

  function createSession(userId, userAgent = '') {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();

    // Clean up expired sessions opportunistically
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now.toISOString());

    db.prepare(`
      INSERT INTO sessions (id, user_id, user_agent, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(tokenHash, userId, String(userAgent || '').slice(0, 250), now.toISOString(), expiresAt);

    return { token, expiresAt };
  }

  function getSessionUser(token) {
    if (!token || typeof token !== 'string') return null;
    const tokenHash = hashToken(token);
    const now = new Date().toISOString();
    const row = db.prepare(`
      SELECT u.*
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.expires_at > ?
    `).get(tokenHash, now);

    return sanitizeUser(row);
  }

  function deleteSession(token) {
    if (!token || typeof token !== 'string') return;
    db.prepare('DELETE FROM sessions WHERE id = ?').run(hashToken(token));
  }

  function updateUserProfile(userId, { name, bio, avatarColor, currentPassword, newPassword }) {
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!existing) {
      const err = new Error('الحساب غير موجود.');
      err.status = 404;
      throw err;
    }

    const nextName = name !== undefined ? String(name).trim() : existing.name;
    if (!nextName || nextName.length < 2) {
      const err = new Error('الاسم يجب أن يكون حرفين على الأقل.');
      err.status = 400;
      throw err;
    }

    const nextBio = bio !== undefined ? String(bio).trim().slice(0, 300) : existing.bio;
    const nextColor = avatarColor && /^#[0-9a-fA-F]{6}$/.test(avatarColor)
      ? avatarColor
      : existing.avatar_color;

    let nextPasswordHash = existing.password_hash;
    if (newPassword !== undefined && newPassword !== '') {
      if (!currentPassword || !verifyPassword(currentPassword, existing.password_hash)) {
        const err = new Error('كلمة المرور الحالية غير صحيحة.');
        err.status = 401;
        throw err;
      }
      if (typeof newPassword !== 'string' || newPassword.length < 6) {
        const err = new Error('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.');
        err.status = 400;
        throw err;
      }
      nextPasswordHash = hashPassword(newPassword);
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE users
      SET name = ?, bio = ?, avatar_color = ?, password_hash = ?, updated_at = ?
      WHERE id = ?
    `).run(nextName, nextBio, nextColor, nextPasswordHash, now, userId);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    return sanitizeUser(updated);
  }

  function getUserState(userId) {
    const row = db.prepare('SELECT * FROM user_state WHERE user_id = ?').get(userId);
    if (!row) {
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO user_state (user_id, preferences_json, progress_json, activities_json, updated_at, version)
        VALUES (?, '{}', '{}', '{}', ?, 1)
      `).run(userId, now);
      return {
        preferences: {},
        progress: {},
        activities: {},
        updatedAt: now,
        version: 1
      };
    }

    return {
      preferences: safeParseJson(row.preferences_json, {}),
      progress: safeParseJson(row.progress_json, {}),
      activities: safeParseJson(row.activities_json, {}),
      updatedAt: row.updated_at,
      version: row.version
    };
  }

  function saveUserState(userId, { preferences, progress, activities, replace = false } = {}) {
    const current = getUserState(userId);
    const nextPreferences = preferences && typeof preferences === 'object'
      ? (replace ? preferences : { ...current.preferences, ...preferences })
      : current.preferences;
    const nextProgress = progress && typeof progress === 'object'
      ? (replace ? progress : { ...current.progress, ...progress })
      : current.progress;
    const nextActivities = activities && typeof activities === 'object'
      ? (replace ? activities : { ...current.activities, ...activities })
      : current.activities;

    const now = new Date().toISOString();
    const nextVersion = (current.version || 0) + 1;

    db.prepare(`
      UPDATE user_state
      SET preferences_json = ?, progress_json = ?, activities_json = ?, updated_at = ?, version = ?
      WHERE user_id = ?
    `).run(
      JSON.stringify(nextPreferences),
      JSON.stringify(nextProgress),
      JSON.stringify(nextActivities),
      now,
      nextVersion,
      userId
    );

    return {
      preferences: nextPreferences,
      progress: nextProgress,
      activities: nextActivities,
      updatedAt: now,
      version: nextVersion
    };
  }

  function normalizeArabicText(text) {
    if (!text) return '';
    return String(text)
      .trim()
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[\u0640ـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/[ىي]/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[؟?.,!،:؛"«»()\[\]{}*\-_\/\\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function upsertKnowledgeBatch(items = []) {
    if (!Array.isArray(items) || items.length === 0) return { inserted: 0, skipped: 0 };
    const now = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO islamic_knowledge (
        id, category, title, original_text, normalized_text,
        source_name, reference, url, authenticity_grade,
        reliability_score, metadata_json, content_hash,
        is_verified, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(content_hash) DO NOTHING
    `);

    let inserted = 0;
    let skipped = 0;
    db.exec('BEGIN');
    try {
      for (const item of items) {
        const category = String(item.category || 'general').trim().toLowerCase();
        const title = String(item.title || '').trim();
        const originalText = String(item.originalText || item.original_text || '').trim();
        const sourceName = String(item.sourceName || item.source_name || '').trim();
        const reference = String(item.reference || '').trim();
        if (!title || !originalText || !sourceName || !reference) {
          skipped++;
          continue;
        }
        const normalizedText = normalizeArabicText(`${title} ${originalText} ${reference}`);
        const contentHash = crypto
          .createHash('sha256')
          .update(`${category}|${reference}|${normalizeArabicText(originalText)}`)
          .digest('hex');

        const info = stmt.run(
          item.id || crypto.randomUUID(),
          category,
          title,
          originalText,
          normalizedText,
          sourceName,
          reference,
          String(item.url || '').trim(),
          String(item.authenticityGrade || item.authenticity_grade || '').trim(),
          typeof item.reliabilityScore === 'number' ? item.reliabilityScore : 0.85,
          JSON.stringify(item.metadata || {}),
          contentHash,
          item.isVerified === false ? 0 : 1,
          now,
          now
        );
        if (info.changes > 0) inserted++;
        else skipped++;
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return { inserted, skipped };
  }

  function searchKnowledge({ query, category = null, limit = 8 } = {}) {
    const normQuery = normalizeArabicText(query);
    if (!normQuery) return [];

    const stopwords = new Set(['ما', 'من', 'في', 'على', 'عن', 'الى', 'هل', 'كيف', 'حكم', 'تفسير', 'حديث', 'ايه', 'سوره', 'معنى', 'ذكر', 'الدليل']);
    const tokens = normQuery.split(' ').filter(t => t.length >= 2 && !stopwords.has(t));
    const searchTokens = tokens.length > 0 ? tokens : normQuery.split(' ').filter(t => t.length >= 2);
    if (searchTokens.length === 0) return [];

    // Try matching all search tokens first (AND) for high-precision multi-word queries,
    // then fall back to OR if needed.
    const topTokens = searchTokens.slice(0, 6);
    const andClauses = topTokens.map(() => 'normalized_text LIKE ?').join(' AND ');
    const orClauses = topTokens.map(() => 'normalized_text LIKE ?').join(' OR ');
    const baseParams = topTokens.map(t => `%${t}%`);

    const buildQuery = (whereClause) => {
      let sql = `
        SELECT * FROM islamic_knowledge
        WHERE is_verified = 1 AND (${whereClause})
      `;
      const p = [...baseParams];
      if (category && category !== 'all') {
        sql += ' AND category = ?';
        p.push(category);
      }
      sql += ' ORDER BY reliability_score DESC LIMIT 120';
      return { sql, params: p };
    };

    const andQ = buildQuery(andClauses);
    let rows = db.prepare(andQ.sql).all(...andQ.params);
    if (rows.length < limit) {
      const orQ = buildQuery(orClauses);
      const seen = new Set(rows.map(r => r.id));
      for (const r of db.prepare(orQ.sql).all(...orQ.params)) {
        if (!seen.has(r.id)) {
          rows.push(r);
          seen.add(r.id);
        }
      }
    }
    const scored = rows.map(row => {
      let matched = 0;
      for (const tok of searchTokens) {
        if (row.normalized_text.includes(tok)) matched++;
      }
      const tokenCoverage = matched / searchTokens.length;
      const exactPhraseBonus = row.normalized_text.includes(normQuery) ? 0.25 : 0;
      const relevanceScore = Math.min(1, tokenCoverage * 0.8 + exactPhraseBonus);
      const combinedScore = relevanceScore * 0.75 + (row.reliability_score || 0.85) * 0.25;

      return {
        id: row.id,
        category: row.category,
        title: row.title,
        originalText: row.original_text,
        sourceName: row.source_name,
        reference: row.reference,
        url: row.url,
        authenticityGrade: row.authenticity_grade,
        reliabilityScore: row.reliability_score,
        relevanceScore: Number(relevanceScore.toFixed(3)),
        combinedScore: Number(combinedScore.toFixed(3)),
        metadata: safeParseJson(row.metadata_json, {})
      };
    });

    return scored
      .filter(r => r.relevanceScore >= 0.3)
      .sort((a, b) => b.combinedScore - a.combinedScore)
      .slice(0, Math.min(20, Math.max(1, limit)));
  }

  function getKnowledgeStats() {
    const rows = db.prepare(`
      SELECT category, COUNT(*) as count
      FROM islamic_knowledge
      WHERE is_verified = 1
      GROUP BY category
    `).all();
    const byCategory = {};
    let total = 0;
    for (const r of rows) {
      byCategory[r.category] = r.count;
      total += r.count;
    }
    return { total, byCategory };
  }

  function findOrCreateOAuthUser({ provider, providerUserId, email, emailVerified = false, name = '' }) {
    const cleanProvider = String(provider || '').trim().toLowerCase();
    const cleanProviderId = String(providerUserId || '').trim();
    const cleanEmail = normalizeEmail(email);

    if (!['google', 'microsoft'].includes(cleanProvider) || !cleanProviderId) {
      const err = new Error('بيانات مزود تسجيل الدخول غير صالحة.');
      err.status = 400;
      throw err;
    }

    const now = new Date().toISOString();

    // 1. Check if this OAuth account is already linked
    const existingLink = db.prepare(`
      SELECT u.*
      FROM oauth_accounts oa
      JOIN users u ON u.id = oa.user_id
      WHERE oa.provider = ? AND oa.provider_user_id = ?
    `).get(cleanProvider, cleanProviderId);

    if (existingLink) {
      db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').run(now, now, existingLink.id);
      db.prepare('UPDATE oauth_accounts SET updated_at = ? WHERE provider = ? AND provider_user_id = ?').run(now, cleanProvider, cleanProviderId);
      const refreshed = db.prepare('SELECT * FROM users WHERE id = ?').get(existingLink.id);
      return sanitizeUser(refreshed);
    }

    // 2. Require verified email before linking to an existing account or creating a new one
    if (!isValidEmail(cleanEmail) || !emailVerified) {
      const err = new Error('البريد الإلكتروني غير موثق من مزود الخدمة. لا يمكن إتمام تسجيل الدخول.');
      err.status = 403;
      throw err;
    }

    const displayName = String(name || '').trim() || cleanEmail.split('@')[0];

    // 3. Check if a user with this verified email already exists -> link automatically
    const existingUser = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
    if (existingUser) {
      db.exec('BEGIN');
      try {
        db.prepare(`
          INSERT INTO oauth_accounts (id, user_id, provider, provider_user_id, email, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(crypto.randomUUID(), existingUser.id, cleanProvider, cleanProviderId, cleanEmail, now, now);

        db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').run(now, now, existingUser.id);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(existingUser.id);
      return sanitizeUser(updated);
    }

    // 4. Create new user + empty user_state + oauth_accounts link
    const userId = crypto.randomUUID();
    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO users (id, email, name, password_hash, bio, avatar_color, created_at, updated_at, last_login_at)
        VALUES (?, ?, ?, '', '', '#f59e0b', ?, ?, ?)
      `).run(userId, cleanEmail, displayName, now, now, now);

      db.prepare(`
        INSERT INTO user_state (user_id, preferences_json, progress_json, activities_json, updated_at, version)
        VALUES (?, '{}', '{}', '{}', ?, 1)
      `).run(userId, now);

      db.prepare(`
        INSERT INTO oauth_accounts (id, user_id, provider, provider_user_id, email, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(crypto.randomUUID(), userId, cleanProvider, cleanProviderId, cleanEmail, now, now);

      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    return sanitizeUser(created);
  }

  function getOAuthProvidersForUser(userId) {
    const rows = db.prepare('SELECT provider FROM oauth_accounts WHERE user_id = ?').all(userId);
    return rows.map(r => r.provider);
  }

  function verifyEmailToken(token) {
    if (!token || typeof token !== 'string') {
      const err = new Error('رمز التحقق غير صالح.');
      err.status = 400;
      throw err;
    }
    const tokenHash = hashToken(token.trim());
    const nowIso = new Date().toISOString();
    const row = db.prepare(`
      SELECT * FROM users
      WHERE verification_token_hash = ? AND verification_expires_at > ?
    `).get(tokenHash, nowIso);

    if (!row) {
      const err = new Error('رابط التحقق غير صالح أو منتهي الصلاحية.');
      err.status = 400;
      throw err;
    }

    db.prepare(`
      UPDATE users
      SET email_verified = 1, verification_token_hash = NULL, verification_expires_at = NULL, updated_at = ?
      WHERE id = ?
    `).run(nowIso, row.id);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(row.id);
    return sanitizeUser(updated);
  }

  function regenerateVerificationToken(email) {
    const cleanEmail = normalizeEmail(email);
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
    if (!row) {
      const err = new Error('لا يوجد حساب مسجل بهذا البريد الإلكتروني. / No account found for this email.');
      err.status = 404;
      throw err;
    }
    if (row.email_verified === 1) {
      const err = new Error('هذا البريد الإلكتروني مؤكد بالفعل. / Email is already verified.');
      err.status = 400;
      throw err;
    }
    const now = new Date();
    const verificationToken = crypto.randomBytes(24).toString('hex');
    const verificationTokenHash = hashToken(verificationToken);
    const verificationExpiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

    db.prepare(`
      UPDATE users
      SET verification_token_hash = ?, verification_expires_at = ?, updated_at = ?
      WHERE id = ?
    `).run(verificationTokenHash, verificationExpiresAt, now.toISOString(), row.id);

    return { user: sanitizeUser(row), verificationToken, verificationExpiresAt };
  }

  function createPasswordResetToken(email) {
    const cleanEmail = normalizeEmail(email);
    if (!isValidEmail(cleanEmail)) {
      const err = new Error('صيغة البريد الإلكتروني غير صحيحة. / Invalid email format.');
      err.status = 400;
      throw err;
    }
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
    if (!row) {
      return null; // Caller should return generic success message to avoid account enumeration
    }
    const now = new Date();
    const resetToken = crypto.randomBytes(24).toString('hex');
    const resetTokenHash = hashToken(resetToken);
    const resetExpiresAt = new Date(now.getTime() + 60 * 60 * 1000).toISOString(); // 1 hour

    db.prepare(`
      UPDATE users
      SET reset_token_hash = ?, reset_expires_at = ?, updated_at = ?
      WHERE id = ?
    `).run(resetTokenHash, resetExpiresAt, now.toISOString(), row.id);

    return { user: sanitizeUser(row), resetToken, resetExpiresAt };
  }

  function resetPasswordWithToken(token, newPassword) {
    if (!token || typeof token !== 'string') {
      const err = new Error('رمز إعادة تعيين كلمة المرور غير صالح. / Invalid reset token.');
      err.status = 400;
      throw err;
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      const err = new Error('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل. / Password must be at least 6 characters.');
      err.status = 400;
      throw err;
    }
    const tokenHash = hashToken(token.trim());
    const nowIso = new Date().toISOString();
    const row = db.prepare(`
      SELECT * FROM users
      WHERE reset_token_hash = ? AND reset_expires_at > ?
    `).get(tokenHash, nowIso);

    if (!row) {
      const err = new Error('رابط إعادة تعيين كلمة المرور غير صالح أو منتهي الصلاحية. / Reset link is invalid or expired.');
      err.status = 400;
      throw err;
    }

    const nextHash = hashPassword(newPassword);
    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE users
        SET password_hash = ?, reset_token_hash = NULL, reset_expires_at = NULL, email_verified = 1, updated_at = ?
        WHERE id = ?
      `).run(nextHash, nowIso, row.id);

      // Revoke existing sessions on password reset
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.id);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(row.id);
    return sanitizeUser(updated);
  }

  function getChatMessages(userId, limit = 100) {
    const rows = db.prepare(`
      SELECT id, role, text, created_at
      FROM chat_messages
      WHERE user_id = ?
      ORDER BY seq ASC
      LIMIT ?
    `).all(userId, Math.min(200, Math.max(1, limit)));

    return rows.map(r => ({
      id: r.id,
      role: r.role,
      text: r.text,
      createdAt: r.created_at
    }));
  }

  function replaceChatMessages(userId, messages = []) {
    if (!Array.isArray(messages)) return [];
    const cleaned = messages
      .filter(m => m && (m.role === 'user' || m.role === 'model' || m.role === 'ai') && typeof m.text === 'string' && m.text.trim())
      .slice(-80)
      .map(m => ({
        role: m.role === 'user' ? 'user' : 'model',
        text: m.text,
        createdAt: m.createdAt || new Date().toISOString()
      }));

    const insertStmt = db.prepare(`
      INSERT INTO chat_messages (id, user_id, seq, role, text, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM chat_messages WHERE user_id = ?').run(userId);
      cleaned.forEach((msg, idx) => {
        insertStmt.run(crypto.randomUUID(), userId, idx + 1, msg.role, msg.text, msg.createdAt);
      });
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    return getChatMessages(userId);
  }

  function close() {
    db.close();
  }

  return {
    db,
    createUser,
    authenticateUser,
    verifyEmailToken,
    regenerateVerificationToken,
    createPasswordResetToken,
    resetPasswordWithToken,
    getChatMessages,
    replaceChatMessages,
    createSession,
    getSessionUser,
    deleteSession,
    updateUserProfile,
    getUserState,
    saveUserState,
    findOrCreateOAuthUser,
    getOAuthProvidersForUser,
    upsertKnowledgeBatch,
    searchKnowledge,
    getKnowledgeStats,
    close
  };
}

module.exports = {
  createDatabase,
  hashPassword,
  verifyPassword,
  normalizeEmail,
  isValidEmail
};
