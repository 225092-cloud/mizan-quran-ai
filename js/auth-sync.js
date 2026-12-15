/**
 * Mizan: Quran AI — Authentication & Cross-Device Cloud Sync Manager
 *
 * Manages:
 * - Email & password registration / login / logout against the backend database
 * - Session persistence across reloads and devices
 * - Automatic debounced synchronization of profile, preferences, progress, and activities
 * - Strict local data isolation when switching or logging out of accounts
 */

class MizaAuthSync {
  constructor() {
    this.tokenKey = 'miza_auth_token';
    this.apiBaseOverrideKey = 'miza_api_base';
    this.appProgressKey = 'miza_app_progress';

    this.userScopedKeys = [
      'miza_theme_mode',
      'miza_gemini_api_key',
      'miza_khatmah_data',
      'miza_bookmarks',
      'miza_prayer_tracker_history',
      'miza_prayer_location',
      'miza_fajr_alarm_preset',
      'miza_fajr_alarm_time',
      'miza_fajr_alarm_timezone',
      'miza_fajr_last_completed_date',
      'miza_custom_alarm_audio',
      'miza_custom_alarm_name',
      'miza_alarm_audio_mode',
      'miza_fajr_nasheed_url',
      'miza_video_viewing_history',
      'miza_discovered_videos_pool',
      'miza_reminders_prefs',
      this.appProgressKey
    ];

    this.user = null;
    this.token = typeof localStorage !== 'undefined' ? localStorage.getItem(this.tokenKey) : null;
    this.syncStatus = this.token ? 'syncing' : 'guest'; // 'guest' | 'syncing' | 'synced' | 'offline' | 'error'
    this.lastSyncedAt = null;
    this.syncTimer = null;
    this.isHydrating = false;
    this.appContextGetter = null;
    this.onAuthChange = null;
    this.onStateHydrated = null;
    this.onSyncStatusChange = null;

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => this.flushSync(true));
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          this.flushSync(true);
        }
      });
    }
  }

  getApiBase() {
    if (typeof localStorage !== 'undefined') {
      const override = localStorage.getItem(this.apiBaseOverrideKey);
      if (override) return override.replace(/\/+$/, '');
    }
    if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
      return 'http://localhost:3000';
    }
    return '';
  }

  setAppContextGetter(getter) {
    this.appContextGetter = getter;
  }

  setSyncStatus(status) {
    this.syncStatus = status;
    if (typeof this.onSyncStatusChange === 'function') {
      this.onSyncStatusChange(status, this.lastSyncedAt);
    }
  }

  async apiFetch(path, options = {}) {
    const url = `${this.getApiBase()}${path}`;
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const res = await fetch(url, {
      credentials: 'include',
      ...options,
      headers
    });

    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    if (!res.ok) {
      const msg = (data && data.error) ? data.error : `HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      err.code = data && data.code ? data.code : undefined;
      throw err;
    }

    return data;
  }

  safeJsonParse(raw, fallback) {
    try {
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  collectLocalState() {
    const ctx = typeof this.appContextGetter === 'function' ? this.appContextGetter() : {};
    const appState = ctx.state || {};
    const audioPlayer = ctx.audioPlayer || null;
    const aiAssistant = ctx.aiAssistant || null;
    const savedProgress = this.safeJsonParse(
      typeof localStorage !== 'undefined' ? localStorage.getItem(this.appProgressKey) : null,
      {}
    );

    const preferences = {
      themeMode: appState.themeMode || (typeof localStorage !== 'undefined' ? localStorage.getItem('miza_theme_mode') : null) || 'auto',
      fontSize: appState.fontSize || savedProgress.fontSize || 28,
      readingMode: appState.readingMode || savedProgress.readingMode || 'study',
      reciter: (audioPlayer && audioPlayer.currentReciter && audioPlayer.currentReciter.id) || savedProgress.reciter || 'ar.alafasy',
      playbackSpeed: (audioPlayer && audioPlayer.playbackRate) || savedProgress.playbackSpeed || 1,
      geminiApiKey: typeof localStorage !== 'undefined' ? (localStorage.getItem('miza_gemini_api_key') || '') : '',
      prayerLocation: this.safeJsonParse(
        typeof localStorage !== 'undefined' ? localStorage.getItem('miza_prayer_location') : null,
        null
      ),
      remindersPrefs: this.safeJsonParse(
        typeof localStorage !== 'undefined' ? localStorage.getItem('miza_reminders_prefs') : null,
        null
      ),
      fajrAlarm: {
        preset: typeof localStorage !== 'undefined' ? (localStorage.getItem('miza_fajr_alarm_preset') || 'exact') : 'exact',
        time: typeof localStorage !== 'undefined' ? (localStorage.getItem('miza_fajr_alarm_time') || '05:01') : '05:01',
        timezone: typeof localStorage !== 'undefined' ? (localStorage.getItem('miza_fajr_alarm_timezone') || 'Africa/Cairo') : 'Africa/Cairo',
        audioMode: typeof localStorage !== 'undefined' ? (localStorage.getItem('miza_alarm_audio_mode') || 'nasheed') : 'nasheed',
        nasheedUrl: typeof localStorage !== 'undefined' ? (localStorage.getItem('miza_fajr_nasheed_url') || '') : '',
        customAudioName: typeof localStorage !== 'undefined' ? (localStorage.getItem('miza_custom_alarm_name') || null) : null,
        customAudioUrl: typeof localStorage !== 'undefined' ? (localStorage.getItem('miza_custom_alarm_audio') || null) : null
      }
    };

    // Guard against huge base64 custom audio exceeding payload limits
    if (preferences.fajrAlarm.customAudioUrl && preferences.fajrAlarm.customAudioUrl.length > 2 * 1024 * 1024) {
      preferences.fajrAlarm.customAudioUrl = null;
    }

    const progress = {
      currentSection: appState.currentSection || savedProgress.currentSection || 'ai-chat',
      currentTab: appState.currentTab || savedProgress.currentTab || 'ai-chat',
      currentSurahNumber: appState.currentSurahNumber || savedProgress.currentSurahNumber || 1,
      currentAyahNumber: appState.currentAyahNumber || savedProgress.currentAyahNumber || 1,
      activeAthkarCategory: appState.activeAthkarCategory || savedProgress.activeAthkarCategory || 'sabah',
      tasbeehCount: typeof appState.tasbeehCount === 'number' ? appState.tasbeehCount : (savedProgress.tasbeehCount || 0),
      tasbeehTarget: typeof appState.tasbeehTarget === 'number' ? appState.tasbeehTarget : (savedProgress.tasbeehTarget || 33),
      khatmahData: this.safeJsonParse(
        typeof localStorage !== 'undefined' ? localStorage.getItem('miza_khatmah_data') : null,
        null
      ),
      bookmarks: this.safeJsonParse(
        typeof localStorage !== 'undefined' ? localStorage.getItem('miza_bookmarks') : null,
        []
      )
    };

    const chatHistory = (aiAssistant && Array.isArray(aiAssistant.chatHistory))
      ? aiAssistant.chatHistory.slice(-40)
      : (Array.isArray(savedProgress.aiChatHistory) ? savedProgress.aiChatHistory.slice(-40) : []);

    const activities = {
      prayerTrackerHistory: this.safeJsonParse(
        typeof localStorage !== 'undefined' ? localStorage.getItem('miza_prayer_tracker_history') : null,
        {}
      ),
      fajrLastCompletedDate: typeof localStorage !== 'undefined' ? (localStorage.getItem('miza_fajr_last_completed_date') || null) : null,
      videoViewingHistory: this.safeJsonParse(
        typeof localStorage !== 'undefined' ? localStorage.getItem('miza_video_viewing_history') : null,
        []
      ),
      videoCustomPool: this.safeJsonParse(
        typeof localStorage !== 'undefined' ? localStorage.getItem('miza_discovered_videos_pool') : null,
        []
      ),
      aiChatHistory: chatHistory
    };

    return { preferences, progress, activities };
  }

  persistAppProgressSnapshot() {
    if (typeof localStorage === 'undefined') return;
    const local = this.collectLocalState();
    try {
      localStorage.setItem(this.appProgressKey, JSON.stringify({
        currentSection: local.progress.currentSection,
        currentTab: local.progress.currentTab,
        currentSurahNumber: local.progress.currentSurahNumber,
        currentAyahNumber: local.progress.currentAyahNumber,
        activeAthkarCategory: local.progress.activeAthkarCategory,
        tasbeehCount: local.progress.tasbeehCount,
        tasbeehTarget: local.progress.tasbeehTarget,
        fontSize: local.preferences.fontSize,
        readingMode: local.preferences.readingMode,
        reciter: local.preferences.reciter,
        playbackSpeed: local.preferences.playbackSpeed,
        aiChatHistory: local.activities.aiChatHistory
      }));
    } catch (e) {
      console.warn('Could not persist local app progress snapshot:', e);
    }
  }

  applyRemoteStateToLocal(remoteState) {
    if (!remoteState || typeof localStorage === 'undefined') return;
    const prefs = remoteState.preferences || {};
    const prog = remoteState.progress || {};
    const acts = remoteState.activities || {};

    if (prefs.themeMode) {
      localStorage.setItem('miza_theme_mode', prefs.themeMode);
    }
    if (typeof prefs.geminiApiKey === 'string') {
      if (prefs.geminiApiKey) {
        localStorage.setItem('miza_gemini_api_key', prefs.geminiApiKey);
      } else {
        localStorage.removeItem('miza_gemini_api_key');
      }
    }
    if (prefs.prayerLocation && typeof prefs.prayerLocation === 'object') {
      localStorage.setItem('miza_prayer_location', JSON.stringify(prefs.prayerLocation));
    }
    if (prefs.remindersPrefs && typeof prefs.remindersPrefs === 'object') {
      localStorage.setItem('miza_reminders_prefs', JSON.stringify(prefs.remindersPrefs));
    }
    if (prefs.fajrAlarm && typeof prefs.fajrAlarm === 'object') {
      const fa = prefs.fajrAlarm;
      if (fa.preset) localStorage.setItem('miza_fajr_alarm_preset', fa.preset);
      if (fa.time) localStorage.setItem('miza_fajr_alarm_time', fa.time);
      if (fa.timezone) localStorage.setItem('miza_fajr_alarm_timezone', fa.timezone);
      if (fa.audioMode) localStorage.setItem('miza_alarm_audio_mode', fa.audioMode);
      if (fa.nasheedUrl !== undefined) localStorage.setItem('miza_fajr_nasheed_url', fa.nasheedUrl || '');
      if (fa.customAudioName) {
        localStorage.setItem('miza_custom_alarm_name', fa.customAudioName);
      } else {
        localStorage.removeItem('miza_custom_alarm_name');
      }
      if (fa.customAudioUrl) {
        localStorage.setItem('miza_custom_alarm_audio', fa.customAudioUrl);
      } else {
        localStorage.removeItem('miza_custom_alarm_audio');
      }
    }

    if (prog.khatmahData && typeof prog.khatmahData === 'object') {
      localStorage.setItem('miza_khatmah_data', JSON.stringify(prog.khatmahData));
    }
    if (Array.isArray(prog.bookmarks)) {
      localStorage.setItem('miza_bookmarks', JSON.stringify(prog.bookmarks));
    }

    if (acts.prayerTrackerHistory && typeof acts.prayerTrackerHistory === 'object') {
      localStorage.setItem('miza_prayer_tracker_history', JSON.stringify(acts.prayerTrackerHistory));
    }
    if (acts.fajrLastCompletedDate) {
      localStorage.setItem('miza_fajr_last_completed_date', acts.fajrLastCompletedDate);
    } else {
      localStorage.removeItem('miza_fajr_last_completed_date');
    }
    if (Array.isArray(acts.videoViewingHistory)) {
      localStorage.setItem('miza_video_viewing_history', JSON.stringify(acts.videoViewingHistory));
    }
    if (Array.isArray(acts.videoCustomPool)) {
      localStorage.setItem('miza_discovered_videos_pool', JSON.stringify(acts.videoCustomPool));
    }

    localStorage.setItem(this.appProgressKey, JSON.stringify({
      currentSection: prog.currentSection || 'ai-chat',
      currentTab: prog.currentTab || 'ai-chat',
      currentSurahNumber: prog.currentSurahNumber || 1,
      currentAyahNumber: prog.currentAyahNumber || 1,
      activeAthkarCategory: prog.activeAthkarCategory || 'sabah',
      tasbeehCount: typeof prog.tasbeehCount === 'number' ? prog.tasbeehCount : 0,
      tasbeehTarget: typeof prog.tasbeehTarget === 'number' ? prog.tasbeehTarget : 33,
      fontSize: prefs.fontSize || 28,
      readingMode: prefs.readingMode || 'study',
      reciter: prefs.reciter || 'ar.alafasy',
      playbackSpeed: prefs.playbackSpeed || 1,
      aiChatHistory: Array.isArray(acts.aiChatHistory) ? acts.aiChatHistory : []
    }));
  }

  clearUserLocalData() {
    if (typeof localStorage === 'undefined') return;
    this.userScopedKeys.forEach(key => {
      localStorage.removeItem(key);
    });
  }

  async initSession() {
    try {
      const data = await this.apiFetch('/api/auth/me', { method: 'GET' });
      if (data && data.user) {
        this.user = data.user;
        this.isHydrating = true;
        this.applyRemoteStateToLocal(data.state);
        this.lastSyncedAt = data.state?.updatedAt || new Date().toISOString();
        this.setSyncStatus('synced');
        if (typeof this.onAuthChange === 'function') this.onAuthChange(this.user);
        if (typeof this.onStateHydrated === 'function') await this.onStateHydrated(data.state);
        this.isHydrating = false;
        return this.user;
      }
    } catch (err) {
      if (err.status === 401) {
        this.user = null;
        this.token = null;
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(this.tokenKey);
        }
        this.setSyncStatus('guest');
      } else {
        this.setSyncStatus('offline');
      }
    }
    if (typeof this.onAuthChange === 'function') this.onAuthChange(this.user);
    return null;
  }

  async register({ name, email, password }) {
    const localSeed = this.collectLocalState();
    const data = await this.apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, initialState: localSeed })
    });

    if (data.requiresVerification) {
      return data;
    }

    this.user = data.user;
    this.token = data.token;
    if (typeof localStorage !== 'undefined' && data.token) {
      localStorage.setItem(this.tokenKey, data.token);
    }

    this.isHydrating = true;
    this.applyRemoteStateToLocal(data.state);
    this.lastSyncedAt = data.state?.updatedAt || new Date().toISOString();
    this.setSyncStatus('synced');
    if (typeof this.onAuthChange === 'function') this.onAuthChange(this.user);
    if (typeof this.onStateHydrated === 'function') await this.onStateHydrated(data.state);
    this.isHydrating = false;
    return data;
  }

  async login({ email, password }) {
    const data = await this.apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });

    this.user = data.user;
    this.token = data.token;
    if (typeof localStorage !== 'undefined' && data.token) {
      localStorage.setItem(this.tokenKey, data.token);
    }

    // Clear any previous local user data before hydrating this user's cloud data
    this.clearUserLocalData();
    this.isHydrating = true;
    this.applyRemoteStateToLocal(data.state);
    this.lastSyncedAt = data.state?.updatedAt || new Date().toISOString();
    this.setSyncStatus('synced');
    if (typeof this.onAuthChange === 'function') this.onAuthChange(this.user);
    if (typeof this.onStateHydrated === 'function') await this.onStateHydrated(data.state);
    this.isHydrating = false;
    return data;
  }

  async logout() {
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    try {
      await this.apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout cleanup
    }
    this.user = null;
    this.token = null;
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(this.tokenKey);
    }
    this.clearUserLocalData();
    this.setSyncStatus('guest');
    if (typeof this.onAuthChange === 'function') this.onAuthChange(null);
    if (typeof this.onStateHydrated === 'function') {
      this.isHydrating = true;
      await this.onStateHydrated({ preferences: {}, progress: {}, activities: {} });
      this.isHydrating = false;
    }
  }

  async updateProfile({ name, bio, avatarColor, currentPassword, newPassword }) {
    const data = await this.apiFetch('/api/user/profile', {
      method: 'PUT',
      body: JSON.stringify({ name, bio, avatarColor, currentPassword, newPassword })
    });
    this.user = data.user;
    if (typeof this.onAuthChange === 'function') this.onAuthChange(this.user);
    return data.user;
  }

  async resendVerification(email) {
    return this.apiFetch('/api/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  }

  async forgotPassword(email) {
    return this.apiFetch('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  }

  async resetPassword(token, newPassword) {
    return this.apiFetch('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword })
    });
  }

  async syncChatHistory(messages) {
    this.persistAppProgressSnapshot();
    if (!this.user || this.isHydrating || !Array.isArray(messages)) return null;
    try {
      this.setSyncStatus('syncing');
      const data = await this.apiFetch('/api/user/chat', {
        method: 'PUT',
        body: JSON.stringify({ messages })
      });
      this.lastSyncedAt = new Date().toISOString();
      this.setSyncStatus('synced');
      return data.messages;
    } catch (err) {
      if (err.status === 401) {
        this.user = null;
        this.token = null;
        if (typeof localStorage !== 'undefined') localStorage.removeItem(this.tokenKey);
        this.setSyncStatus('guest');
        if (typeof this.onAuthChange === 'function') this.onAuthChange(null);
      } else {
        this.setSyncStatus('offline');
      }
      return null;
    }
  }

  scheduleSync(delayMs = 600) {
    this.persistAppProgressSnapshot();
    if (!this.user || this.isHydrating) return;

    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
    }
    this.setSyncStatus('syncing');
    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      this.flushSync(false);
    }, delayMs);
  }

  async flushSync(keepalive = false) {
    this.persistAppProgressSnapshot();
    if (!this.user || this.isHydrating) return null;

    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }

    const payload = this.collectLocalState();
    try {
      this.setSyncStatus('syncing');
      const data = await this.apiFetch('/api/user/state', {
        method: 'PUT',
        keepalive: Boolean(keepalive),
        body: JSON.stringify({ ...payload, replace: true })
      });
      this.lastSyncedAt = data.state?.updatedAt || new Date().toISOString();
      this.setSyncStatus('synced');
      return data.state;
    } catch (err) {
      if (err.status === 401) {
        this.user = null;
        this.token = null;
        if (typeof localStorage !== 'undefined') localStorage.removeItem(this.tokenKey);
        this.setSyncStatus('guest');
        if (typeof this.onAuthChange === 'function') this.onAuthChange(null);
      } else {
        this.setSyncStatus('offline');
      }
      return null;
    }
  }
}

if (typeof window !== 'undefined') {
  window.MizaAuthSync = MizaAuthSync;
  window.mizaAuthSync = new MizaAuthSync();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MizaAuthSync };
}
