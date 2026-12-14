/**
 * Mizan: Quran AI — Prayer Adhan, Salawat & Configurable Quran Ayah Reminders
 *
 * - Prayer-Time Adhan: real Adhan audio (Makkah / Madinah / Al-Aqsa / custom / fallback chime)
 *   + OS/lock-screen Notification via Service Worker, deduplicated per prayer/day.
 * - Salawat Reminder: selectable audio (spoken Arabic Salawat, custom audio, chime, soft bell)
 *   at configurable intervals without overlapping timers.
 * - Background delivery (screen locked): Web Push via sw.js + backend/push.js (see syncPush()).
 * - Quran Ayah Reminder: verified Arabic ayah from QURAN_DATA every 3 min by default (3,5,10,15,30,60),
 *   with enable/pause/resume/disable controls, OS/lock-screen notification, and recent-ayah deduplication.
 */

class MizaRemindersManager {
  constructor(prayerQibla = null) {
    this.storageKey = 'miza_reminders_prefs';
    this.prayerQibla = prayerQibla;
    this.prefs = this.loadPrefs();

    this.adhanTimer = null;
    this.salawatTimer = null;
    this.quranTimer = null;
    this.lastAdhanKey = null;
    this.lastSalawatAt = Date.now();
    this.lastQuranAt = Date.now();
    this.recentAyahs = [];
    this.activeAudio = null;
    this.onToast = null;
    this.onPrefsChange = null;
    this.swRegistration = null;
    this.pushActive = false;
    this.pushSyncTimer = null;
    this.voiceAudioUrl = 'assets/audio/salawat-ar-male.mp3';

    this.adhanAudioUrls = {
      makkah: 'https://cdn.aladhan.com/audio/adhans/a1.mp3',
      madinah: 'https://cdn.aladhan.com/audio/adhans/a2.mp3',
      alaqsa: 'https://cdn.aladhan.com/audio/adhans/a4.mp3'
    };

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then((reg) => {
        this.swRegistration = reg;
      }).catch(() => {});
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          this.checkCatchUpReminders();
        }
      });
    }
  }

  getDefaultPrefs() {
    return {
      adhanEnabled: true,
      adhanSound: 'makkah',
      adhanCustomUrl: null,
      adhanCustomName: null,
      salawatEnabled: false,
      salawatIntervalMin: 15,
      salawatSound: 'voice',
      quranReminderEnabled: false,
      quranReminderPaused: false,
      quranReminderIntervalMin: 3
    };
  }

  loadPrefs() {
    try {
      if (typeof localStorage === 'undefined') return this.getDefaultPrefs();
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return this.getDefaultPrefs();
      const merged = { ...this.getDefaultPrefs(), ...JSON.parse(raw) };
      if (merged.salawatSound === 'tts') merged.salawatSound = 'voice'; // old default (robotic browser voice)
      return merged;
    } catch {
      return this.getDefaultPrefs();
    }
  }

  savePrefs(partial = {}) {
    this.prefs = { ...this.prefs, ...partial };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.storageKey, JSON.stringify(this.prefs));
      }
    } catch {}
    if (typeof this.onPrefsChange === 'function') {
      this.onPrefsChange(this.prefs);
    }
    this.schedulePushSync();
  }

  // ---------- Background delivery via Web Push ----------
  getApiBase() {
    try {
      if (typeof window !== 'undefined' && window.mizaAuthSync && typeof window.mizaAuthSync.getApiBase === 'function') {
        return window.mizaAuthSync.getApiBase();
      }
    } catch {}
    return '';
  }

  schedulePushSync() {
    if (typeof window === 'undefined') return;
    clearTimeout(this.pushSyncTimer);
    this.pushSyncTimer = setTimeout(() => { this.syncPush().catch(() => {}); }, 700);
  }

  urlBase64ToUint8Array(b64) {
    const pad = '='.repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }

  /** Returns: 'active' | 'off' | 'unsupported' | 'no-permission' | 'server-unavailable' | 'error' */
  async syncPush() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || typeof PushManager === 'undefined' || typeof Notification === 'undefined') {
      this.pushActive = false;
      return 'unsupported';
    }
    try {
      const p = this.prefs;
      const want = Boolean(p.salawatEnabled || (p.quranReminderEnabled && !p.quranReminderPaused));
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      const base = this.getApiBase();

      if (!want) {
        if (sub) {
          const endpoint = sub.endpoint;
          await sub.unsubscribe().catch(() => {});
          fetch(`${base}/api/push/unsubscribe`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint }) }).catch(() => {});
        }
        this.pushActive = false;
        return 'off';
      }
      if (Notification.permission !== 'granted') { this.pushActive = false; return 'no-permission'; }

      if (!sub) {
        const keyRes = await fetch(`${base}/api/push/public-key`);
        if (!keyRes.ok) { this.pushActive = false; return 'server-unavailable'; }
        const { publicKey } = await keyRes.json();
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: this.urlBase64ToUint8Array(publicKey) });
      }
      const res = await fetch(`${base}/api/push/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription: sub.toJSON(),
          prefs: {
            salawatEnabled: Boolean(p.salawatEnabled),
            salawatIntervalMin: p.salawatIntervalMin,
            quranEnabled: Boolean(p.quranReminderEnabled && !p.quranReminderPaused),
            quranIntervalMin: p.quranReminderIntervalMin
          }
        })
      });
      this.pushActive = res.ok;
      return res.ok ? 'active' : 'server-unavailable';
    } catch {
      this.pushActive = false;
      return 'error';
    }
  }

  async requestNotificationPermission() {
    if (typeof Notification === 'undefined') return 'unsupported';
    if (Notification.permission === 'granted') { this.schedulePushSync(); return 'granted'; }
    if (Notification.permission === 'denied') return 'denied';
    try {
      const res = await Notification.requestPermission();
      if (res === 'granted') this.schedulePushSync();
      return res;
    } catch {
      return 'denied';
    }
  }

  sendBrowserNotification(title, body, tag = 'miza-reminder') {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const opts = {
      body,
      dir: 'rtl',
      lang: 'ar',
      tag,
      renotify: true,
      requireInteraction: false
    };
    if (this.swRegistration && typeof this.swRegistration.showNotification === 'function') {
      this.swRegistration.showNotification(title, opts).catch(() => {
        try { new Notification(title, opts); } catch {}
      });
    } else {
      try { new Notification(title, opts); } catch {}
    }
  }

  stopActiveAudio() {
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {}
      this.activeAudio = null;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  }

  playTonePalette(kind = 'chime') {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      const palettes = {
        makkah: [440, 554.37, 659.25, 554.37, 440],
        madinah: [523.25, 659.25, 783.99, 659.25],
        alaqsa: [493.88, 659.25, 739.99, 659.25],
        soft_bell: [659.25, 880],
        chime: [587.33, 783.99],
        adhan: [523.25, 659.25, 783.99, 659.25]
      };
      const notes = palettes[kind] || palettes.chime;
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + idx * 0.24;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.48);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.52);
      });
    } catch {}
  }

  playSound(kind = 'chime', customDataUrl = null) {
    if (typeof window === 'undefined') return false;
    this.stopActiveAudio();

    if (kind === 'custom' && customDataUrl && typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(customDataUrl);
        this.activeAudio = audio;
        audio.play().catch(() => this.playTonePalette('chime'));
        return true;
      } catch {
        this.playTonePalette('chime');
        return true;
      }
    }

    if (kind === 'voice' && typeof Audio !== 'undefined') {
      // Real recorded human voice saying "صلّي على محمد" (local file, no online TTS)
      try {
        const audio = new Audio(this.voiceAudioUrl);
        this.activeAudio = audio;
        audio.addEventListener('error', () => this.playTonePalette('soft_bell'));
        audio.play().catch(() => this.playTonePalette('soft_bell'));
        return true;
      } catch {
        this.playTonePalette('soft_bell');
        return true;
      }
    }

    if (this.adhanAudioUrls[kind] && typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(this.adhanAudioUrls[kind]);
        this.activeAudio = audio;
        audio.play().catch(() => this.playTonePalette(kind));
        return true;
      } catch {
        this.playTonePalette(kind);
        return true;
      }
    }

    if (kind === 'tts' && window.speechSynthesis) {
      try {
        const u = new SpeechSynthesisUtterance('اللهم صل وسلم على نبينا محمد');
        u.lang = 'ar-SA';
        u.rate = 0.95;
        window.speechSynthesis.speak(u);
        return true;
      } catch {}
    }

    this.playTonePalette(kind);
    return true;
  }

  playGentleChime(type = 'chime') {
    this.playTonePalette(type);
  }

  showToast(payload) {
    if (typeof this.onToast === 'function') {
      this.onToast(payload);
    }
  }

  // --- 1. Prayer-Time Adhan ---
  checkAdhanNow() {
    if (!this.prefs.adhanEnabled || !this.prayerQibla || !this.prayerQibla.timings) return;
    const clock = this.prayerQibla.getWallClockInTimezone(this.prayerQibla.timezone);
    const nowHHMM = `${String(clock.hour).padStart(2, '0')}:${String(clock.minute).padStart(2, '0')}`;
    const prayers = [
      { key: 'Fajr', name: 'الفجر' },
      { key: 'Dhuhr', name: 'الظهر' },
      { key: 'Asr', name: 'العصر' },
      { key: 'Maghrib', name: 'المغرب' },
      { key: 'Isha', name: 'العشاء' }
    ];

    for (const p of prayers) {
      const rawTime = (this.prayerQibla.timings[p.key] || '').slice(0, 5);
      if (rawTime === nowHHMM) {
        const dedupeKey = `${clock.dateKey}:${p.key}`;
        if (this.lastAdhanKey !== dedupeKey) {
          this.lastAdhanKey = dedupeKey;
          const soundKey = this.prefs.adhanSound || 'makkah';
          this.playSound(soundKey, this.prefs.adhanCustomUrl);
          const title = `🕌 حان الآن وقت أذان ${p.name}`;
          const body = `التوقيت المحلي: ${rawTime} — ${this.prayerQibla.city || ''}`;
          this.sendBrowserNotification(title, body, `adhan-${p.key}`);
          this.showToast({ type: 'adhan', title, body });
        }
      }
    }
  }

  startAdhanScheduler() {
    this.stopAdhanScheduler();
    if (!this.prefs.adhanEnabled) return;
    this.checkAdhanNow();
    this.adhanTimer = setInterval(() => this.checkAdhanNow(), 15000);
  }

  stopAdhanScheduler() {
    if (this.adhanTimer) {
      clearInterval(this.adhanTimer);
      this.adhanTimer = null;
    }
  }

  // --- 2. Salawat Reminders ---
  triggerSalawatNow() {
    this.lastSalawatAt = Date.now();
    this.playSound(this.prefs.salawatSound || 'voice');
    const title = 'ﷺ تذكير بالصلاة على النبي';
    const body = 'صلّي على محمد ﷺ';
    this.sendBrowserNotification(title, body, 'miza-salawat');
    this.showToast({ type: 'salawat', title, body });
  }

  startSalawatReminder() {
    this.stopSalawatReminder();
    if (!this.prefs.salawatEnabled) return;

    const intervalMs = Math.max(1, parseInt(this.prefs.salawatIntervalMin, 10) || 15) * 60 * 1000;
    this.lastSalawatAt = Date.now();
    this.salawatTimer = setInterval(() => {
      if (!this.prefs.salawatEnabled) return;
      if (this.pushActive && typeof document !== 'undefined' && document.hidden) return; // push delivers it
      this.triggerSalawatNow();
    }, intervalMs);
  }

  stopSalawatReminder() {
    if (this.salawatTimer) {
      clearInterval(this.salawatTimer);
      this.salawatTimer = null;
    }
  }

  // --- 3. Configurable Quran Ayah Reminders ---
  async fetchVerifiedRandomAyah() {
    if (typeof QURAN_DATA === 'undefined' || !Array.isArray(QURAN_DATA.surahs)) {
      return null;
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      const surahMeta = QURAN_DATA.surahs[Math.floor(Math.random() * QURAN_DATA.surahs.length)];
      if (!surahMeta) continue;
      try {
        const surahData = await QURAN_DATA.getSurah(surahMeta.number);
        const ayahs = surahData?.ayahs || [];
        if (ayahs.length === 0) continue;
        const ayah = ayahs[Math.floor(Math.random() * ayahs.length)];
        const key = `${surahMeta.number}:${ayah.numberInSurah}`;
        if (this.recentAyahs.includes(key) && attempt < 4) continue;

        this.recentAyahs.push(key);
        if (this.recentAyahs.length > 50) this.recentAyahs.shift();

        return {
          text: ayah.text,
          surahName: surahMeta.name,
          surahNumber: surahMeta.number,
          ayahNumber: ayah.numberInSurah,
          reference: `${surahMeta.name} (${surahMeta.number}:${ayah.numberInSurah})`,
          url: `https://quran.com/${surahMeta.number}/${ayah.numberInSurah}`
        };
      } catch {
        continue;
      }
    }
    return null;
  }

  async triggerQuranReminderNow() {
    this.lastQuranAt = Date.now();
    const ayah = await this.fetchVerifiedRandomAyah();
    if (!ayah) return null;
    this.playTonePalette('chime');
    const title = `📖 آية وتدبر — ${ayah.reference}`;
    const body = `﴿${ayah.text}﴾`;
    this.sendBrowserNotification(title, body, 'miza-quran');
    this.showToast({
      type: 'quran',
      title,
      body,
      reference: ayah.reference,
      url: ayah.url
    });
    return ayah;
  }

  startQuranReminder() {
    this.stopQuranReminder();
    if (!this.prefs.quranReminderEnabled || this.prefs.quranReminderPaused) return;

    const intervalMs = Math.max(1, parseInt(this.prefs.quranReminderIntervalMin, 10) || 3) * 60 * 1000;
    this.lastQuranAt = Date.now();
    this.quranTimer = setInterval(() => {
      if (!this.prefs.quranReminderEnabled || this.prefs.quranReminderPaused) return;
      if (this.pushActive && typeof document !== 'undefined' && document.hidden) return; // push delivers it
      this.triggerQuranReminderNow();
    }, intervalMs);
  }

  stopQuranReminder() {
    if (this.quranTimer) {
      clearInterval(this.quranTimer);
      this.quranTimer = null;
    }
  }

  checkCatchUpReminders() {
    this.checkAdhanNow();
    const now = Date.now();
    if (this.pushActive) return; // server push already delivered them while away
    if (this.prefs.salawatEnabled) {
      const sMs = Math.max(1, parseInt(this.prefs.salawatIntervalMin, 10) || 15) * 60 * 1000;
      if (now - this.lastSalawatAt >= sMs) {
        this.triggerSalawatNow();
      }
    }
    if (this.prefs.quranReminderEnabled && !this.prefs.quranReminderPaused) {
      const qMs = Math.max(1, parseInt(this.prefs.quranReminderIntervalMin, 10) || 3) * 60 * 1000;
      if (now - this.lastQuranAt >= qMs) {
        this.triggerQuranReminderNow();
      }
    }
  }

  initAll() {
    this.startAdhanScheduler();
    this.startSalawatReminder();
    this.startQuranReminder();
    this.schedulePushSync();
  }
}

if (typeof window !== 'undefined') {
  window.MizaRemindersManager = MizaRemindersManager;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MizaRemindersManager };
}
