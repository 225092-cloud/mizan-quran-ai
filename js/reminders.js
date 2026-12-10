/**
 * Miza: Quran AI — Prayer Adhan, Salawat & Configurable Quran Ayah Reminders
 *
 * - Prayer-Time Adhan: foreground audio + optional Notification API, deduplicated per prayer/day.
 * - Salawat Reminder: audible chime + visual toast at configurable intervals, no overlapping timers.
 * - Quran Ayah Reminder: verified Arabic ayah from QURAN_DATA every 3 min by default (3,5,10,15,30,60),
 *   with enable/pause/resume/disable controls and recent-ayah deduplication.
 *
 * Platform Note: Web pages cannot guarantee exact background/closed-browser timers on all devices.
 * Reminders run reliably while the app tab is open and use Notification API when permitted.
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
    this.recentAyahs = [];
    this.onToast = null;
    this.onPrefsChange = null;
  }

  getDefaultPrefs() {
    return {
      adhanEnabled: true,
      salawatEnabled: false,
      salawatIntervalMin: 15,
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
      return { ...this.getDefaultPrefs(), ...JSON.parse(raw) };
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
  }

  async requestNotificationPermission() {
    if (typeof Notification === 'undefined') return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    try {
      return await Notification.requestPermission();
    } catch {
      return 'denied';
    }
  }

  sendBrowserNotification(title, body) {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(title, { body, dir: 'rtl', lang: 'ar' });
      } catch {}
    }
  }

  playGentleChime(type = 'chime') {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      const notes = type === 'adhan' ? [523.25, 659.25, 783.99, 659.25] : [587.33, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + idx * 0.22;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.12, start + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.5);
      });
    } catch {}
  }

  showToast(payload) {
    if (typeof this.onToast === 'function') {
      this.onToast(payload);
    }
  }

  // --- 1. Prayer-Time Adhan ---
  startAdhanScheduler() {
    this.stopAdhanScheduler();
    if (!this.prefs.adhanEnabled) return;

    const check = () => {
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
            this.playGentleChime('adhan');
            const title = `🕌 حان الآن وقت أذان ${p.name}`;
            const body = `التوقيت المحلي: ${rawTime} — ${this.prayerQibla.city || ''}`;
            this.sendBrowserNotification(title, body);
            this.showToast({ type: 'adhan', title, body });
          }
        }
      }
    };

    check();
    this.adhanTimer = setInterval(check, 15000);
  }

  stopAdhanScheduler() {
    if (this.adhanTimer) {
      clearInterval(this.adhanTimer);
      this.adhanTimer = null;
    }
  }

  // --- 2. Salawat Reminders ---
  startSalawatReminder() {
    this.stopSalawatReminder();
    if (!this.prefs.salawatEnabled) return;

    const intervalMs = Math.max(1, parseInt(this.prefs.salawatIntervalMin, 10) || 15) * 60 * 1000;
    this.salawatTimer = setInterval(() => {
      if (!this.prefs.salawatEnabled) return;
      this.playGentleChime('chime');
      const title = 'ﷺ تذكير بالصلاة على النبي';
      const body = 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ ﷺ';
      this.sendBrowserNotification(title, body);
      this.showToast({ type: 'salawat', title, body });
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
    const ayah = await this.fetchVerifiedRandomAyah();
    if (!ayah) return null;
    this.playGentleChime('chime');
    const title = `📖 آية وتدبر — ${ayah.reference}`;
    const body = `﴿${ayah.text}﴾`;
    this.sendBrowserNotification(title, body);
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
    this.quranTimer = setInterval(() => {
      if (!this.prefs.quranReminderEnabled || this.prefs.quranReminderPaused) return;
      this.triggerQuranReminderNow();
    }, intervalMs);
  }

  stopQuranReminder() {
    if (this.quranTimer) {
      clearInterval(this.quranTimer);
      this.quranTimer = null;
    }
  }

  initAll() {
    this.startAdhanScheduler();
    this.startSalawatReminder();
    this.startQuranReminder();
  }
}

if (typeof window !== 'undefined') {
  window.MizaRemindersManager = MizaRemindersManager;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MizaRemindersManager };
}
