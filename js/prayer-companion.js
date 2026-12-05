/**
 * Miza: Quran AI - Prayer Companion & Tracking Module
 * 
 * Coordinates:
 * - Daily prayer calculations, city adjustments, and next prayer countdown.
 * - Fajr alarm settings & custom audio configuration.
 * - Voluntary daily prayer tracker with weekly/monthly stats and streaks.
 */

class MizaPrayerCompanion {
  constructor(prayerQibla, fajrAlarm) {
    this.prayerQibla = prayerQibla || new MizaPrayerQibla();
    this.fajrAlarm = fajrAlarm || new MizaFajrAlarm();
    this.storageKey = 'miza_prayer_tracker_history';
    this.prayerNotifStorageKey = 'miza_prayer_notif_settings';
    this.salawatStorageKey = 'miza_salawat_settings';
    this.firedAlertsStorageKey = 'miza_fired_prayer_alerts';

    this.trackingData = this.loadTrackingData();
    this.prayerNotifSettings = this.loadPrayerNotifSettings();
    this.salawatSettings = this.loadSalawatSettings();
    this.firedAlerts = this.loadFiredAlerts();

    this.adhanUrls = [
      'https://cdn.aladhan.com/audio/adhans/a1.mp3',
      'https://www.islamcan.com/audio/adhan/azan1.mp3'
    ];
    this.adhanAudio = typeof Audio !== 'undefined' ? new Audio() : null;
    this.isAdhanPlaying = false;
    this.schedulerTimer = null;
    this.notificationCallbacks = [];
  }

  /**
   * Loads tracking records from localStorage
   */
  loadTrackingData() {
    try {
      const data = localStorage.getItem(this.storageKey);
      return data ? JSON.parse(data) : {};
    } catch (e) {
      console.warn("Could not load prayer tracking history:", e);
      return {};
    }
  }

  /**
   * Saves tracking records to localStorage
   */
  saveTrackingData() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.trackingData));
    } catch (e) {
      console.warn("Could not save prayer tracking history:", e);
    }
  }

  /**
   * Returns today's ISO date string (YYYY-MM-DD)
   */
  getTodayDateKey() {
    const today = new Date();
    return today.toISOString().split('T')[0];
  }

  /**
   * Gets today's tracking status for all prayers
   */
  getTodayRecord() {
    const key = this.getTodayDateKey();
    if (!this.trackingData[key]) {
      this.trackingData[key] = {
        fajr: false,
        dhuhr: false,
        asr: false,
        maghrib: false,
        isha: false,
        sunan: false,
        qiyam: false,
        awakeningChallengeCompleted: false
      };
      this.saveTrackingData();
    }
    return this.trackingData[key];
  }

  /**
   * Toggles completion status for a prayer
   */
  togglePrayer(prayerKey) {
    const today = this.getTodayRecord();
    if (today[prayerKey] !== undefined) {
      today[prayerKey] = !today[prayerKey];
      this.saveTrackingData();
    }
    return today;
  }

  /**
   * Records awakening challenge completed
   */
  recordAwakeningCompleted(challengeType) {
    const today = this.getTodayRecord();
    today.awakeningChallengeCompleted = true;
    today.challengeType = challengeType;
    this.saveTrackingData();
  }

  /**
   * Calculates completion streak & statistics
   */
  getStatistics() {
    const keys = Object.keys(this.trackingData).sort();
    const todayKey = this.getTodayDateKey();
    let currentStreak = 0;
    let totalCompletedPrayers = 0;
    let daysTracked = keys.length;

    // Check last 7 days (weekly summary)
    let weeklyCount = 0;
    const past7Days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const rec = this.trackingData[dateStr] || { fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false };
      const completedToday = [rec.fajr, rec.dhuhr, rec.asr, rec.maghrib, rec.isha].filter(Boolean).length;
      weeklyCount += completedToday;
      past7Days.push({
        date: dateStr,
        dayName: d.toLocaleDateString('ar-EG', { weekday: 'short' }),
        completed: completedToday,
        isToday: dateStr === todayKey
      });
    }

    // Calculate streak
    let tempDate = new Date();
    while (true) {
      const dStr = tempDate.toISOString().split('T')[0];
      const rec = this.trackingData[dStr];
      if (rec && (rec.fajr || rec.dhuhr || rec.asr || rec.maghrib || rec.isha)) {
        currentStreak++;
        tempDate.setDate(tempDate.getDate() - 1);
      } else {
        break;
      }
    }

    return {
      currentStreak,
      weeklyCompleted: weeklyCount,
      weeklyTotal: 35, // 5 prayers * 7 days
      weeklyPercentage: Math.round((weeklyCount / 35) * 100),
      past7Days
    };
  }

  // =========================================================================
  // ADHAN & 5-MINUTE PRE-PRAYER NOTIFICATIONS
  // =========================================================================
  loadPrayerNotifSettings() {
    try {
      if (typeof localStorage === 'undefined') return { adhanEnabled: true, prePrayerReminderEnabled: true, leadMinutes: 5 };
      const raw = localStorage.getItem(this.prayerNotifStorageKey);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        adhanEnabled: parsed.adhanEnabled !== undefined ? Boolean(parsed.adhanEnabled) : true,
        prePrayerReminderEnabled: parsed.prePrayerReminderEnabled !== undefined ? Boolean(parsed.prePrayerReminderEnabled) : true,
        leadMinutes: 5
      };
    } catch {
      return { adhanEnabled: true, prePrayerReminderEnabled: true, leadMinutes: 5 };
    }
  }

  savePrayerNotifSettings(updates = {}) {
    this.prayerNotifSettings = { ...this.prayerNotifSettings, ...updates, leadMinutes: 5 };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.prayerNotifStorageKey, JSON.stringify(this.prayerNotifSettings));
      }
    } catch (e) {
      console.warn('Could not save prayer notification settings:', e);
    }
    return this.prayerNotifSettings;
  }

  loadFiredAlerts() {
    try {
      if (typeof localStorage === 'undefined') return {};
      const raw = localStorage.getItem(this.firedAlertsStorageKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  markAlertFired(key, isoDate) {
    this.firedAlerts[key] = true;
    // Prune older dates to keep storage small
    const pruned = {};
    for (const k of Object.keys(this.firedAlerts)) {
      if (k.startsWith(isoDate)) pruned[k] = true;
    }
    this.firedAlerts = pruned;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.firedAlertsStorageKey, JSON.stringify(this.firedAlerts));
      }
    } catch {}
  }

  onNotification(cb) {
    if (typeof cb === 'function') this.notificationCallbacks.push(cb);
  }

  async requestNotificationPermission() {
    if (typeof Notification === 'undefined') {
      return { supported: false, permission: 'unsupported' };
    }
    if (Notification.permission === 'granted') {
      return { supported: true, permission: 'granted' };
    }
    if (Notification.permission === 'denied') {
      return { supported: true, permission: 'denied' };
    }
    try {
      const perm = await Notification.requestPermission();
      return { supported: true, permission: perm };
    } catch {
      return { supported: true, permission: Notification.permission };
    }
  }

  dispatchNotification(title, body, type = 'info', extra = {}) {
    let browserNotifSent = false;
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(title, {
          body,
          tag: extra.tag || `mizan-${type}`,
          requireInteraction: type === 'adhan'
        });
        browserNotifSent = true;
      } catch (e) {
        console.warn('Browser Notification failed:', e.message);
      }
    }

    const payload = { title, body, type, browserNotifSent, timestamp: Date.now(), ...extra };
    this.notificationCallbacks.forEach(cb => cb(payload));
    return payload;
  }

  async playAdhan(prayerName = 'الصلاة') {
    if (!this.adhanAudio) return { playing: false, reason: 'no_audio_element' };

    for (const url of this.adhanUrls) {
      try {
        this.adhanAudio.pause();
        this.adhanAudio.src = url;
        this.adhanAudio.currentTime = 0;
        await this.adhanAudio.play();
        this.isAdhanPlaying = true;
        this.adhanAudio.onended = () => { this.isAdhanPlaying = false; };
        return { playing: true, url };
      } catch (err) {
        console.warn(`Adhan play attempt failed for ${url}:`, err.message);
        if (err && err.name === 'NotAllowedError') {
          this.isAdhanPlaying = false;
          return { playing: false, autoplayBlocked: true, prayerName };
        }
      }
    }

    this.isAdhanPlaying = false;
    return { playing: false, reason: 'stream_failed', prayerName };
  }

  stopAdhan() {
    if (this.adhanAudio) {
      try {
        this.adhanAudio.pause();
        this.adhanAudio.currentTime = 0;
      } catch {}
    }
    this.isAdhanPlaying = false;
  }

  /**
   * Checks current wall-clock time in prayerQibla.timezone against the 5 prayer times:
   * - Fires a notification 5 minutes before each prayer.
   * - Plays Adhan and notifies at the exact prayer time.
   */
  async checkPrayerSchedule(nowDate = new Date()) {
    const timings = this.prayerQibla?.timings;
    if (!timings) return [];

    const clock = this.prayerQibla.getWallClockInTimezone(this.prayerQibla.timezone, nowDate);
    const nowMins = clock.hour * 60 + clock.minute;

    const prayers = [
      { key: 'Fajr', name: 'الفجر' },
      { key: 'Dhuhr', name: 'الظهر' },
      { key: 'Asr', name: 'العصر' },
      { key: 'Maghrib', name: 'المغرب' },
      { key: 'Isha', name: 'العشاء' }
    ];

    const triggered = [];

    for (const p of prayers) {
      const clean = this.prayerQibla.cleanTimeString(timings[p.key]);
      if (!clean) continue;
      const [h, m] = clean.split(':').map(Number);
      const prayerMins = h * 60 + m;
      const preMins = prayerMins - 5;

      // 5-minute pre-prayer notification
      const preKey = `${clock.isoDate}:${p.key}:pre5`;
      if (this.prayerNotifSettings.prePrayerReminderEnabled && nowMins === preMins && !this.firedAlerts[preKey]) {
        this.markAlertFired(preKey, clock.isoDate);
        const evt = this.dispatchNotification(
          `اقتربت صلاة ${p.name} 🕌`,
          `اقترب موعد صلاة ${p.name} — متبقي 5 دقائق على الأذان (${clean}).`,
          'pre_prayer',
          { prayerKey: p.key, prayerName: p.name, time: clean, tag: preKey }
        );
        triggered.push(evt);
      }

      // Exact prayer time: Adhan + Notification
      const adhanKey = `${clock.isoDate}:${p.key}:adhan`;
      if (nowMins === prayerMins && !this.firedAlerts[adhanKey]) {
        this.markAlertFired(adhanKey, clock.isoDate);
        let adhanResult = { playing: false };
        if (this.prayerNotifSettings.adhanEnabled) {
          adhanResult = await this.playAdhan(p.name);
        }
        const bodyText = adhanResult.autoplayBlocked
          ? `حان الآن موعد صلاة ${p.name} (${clean}). اضغط على زر «تشغيل الأذان» بالصفحة لسماع الأذان.`
          : `حان الآن موعد أذان ${p.name} (${clean}). حيّ على الصلاة.`;
        const evt = this.dispatchNotification(
          `حان الآن أذان ${p.name} 🕌`,
          bodyText,
          'adhan',
          { prayerKey: p.key, prayerName: p.name, time: clean, adhanResult, tag: adhanKey }
        );
        triggered.push(evt);
      }
    }

    return triggered;
  }

  // =========================================================================
  // SALAWAT REMINDERS (Persistent interval 15 / 30 / 60 min + enable/disable)
  // =========================================================================
  loadSalawatSettings() {
    try {
      if (typeof localStorage === 'undefined') {
        return { enabled: true, intervalMinutes: 30, lastRemindedAt: Date.now() };
      }
      const raw = localStorage.getItem(this.salawatStorageKey);
      const parsed = raw ? JSON.parse(raw) : {};
      const interval = [15, 30, 60].includes(Number(parsed.intervalMinutes)) ? Number(parsed.intervalMinutes) : 30;
      return {
        enabled: parsed.enabled !== undefined ? Boolean(parsed.enabled) : true,
        intervalMinutes: interval,
        lastRemindedAt: typeof parsed.lastRemindedAt === 'number' ? parsed.lastRemindedAt : Date.now()
      };
    } catch {
      return { enabled: true, intervalMinutes: 30, lastRemindedAt: Date.now() };
    }
  }

  saveSalawatSettings(updates = {}) {
    const next = { ...this.salawatSettings, ...updates };
    if (updates.intervalMinutes !== undefined) {
      const mins = Number(updates.intervalMinutes);
      next.intervalMinutes = [15, 30, 60].includes(mins) ? mins : 30;
    }
    this.salawatSettings = next;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.salawatStorageKey, JSON.stringify(this.salawatSettings));
      }
    } catch (e) {
      console.warn('Could not save salawat settings:', e);
    }
    return this.salawatSettings;
  }

  triggerSalawatReminder(nowMs = Date.now()) {
    this.saveSalawatSettings({ lastRemindedAt: nowMs });
    return this.dispatchNotification(
      'تذكير بالصلاة على النبي ﷺ',
      'اللهم صلِّ وسلم على نبينا محمد ﷺ',
      'salawat',
      { tag: 'mizan-salawat' }
    );
  }

  checkSalawatReminder(nowMs = Date.now()) {
    if (!this.salawatSettings.enabled) return null;
    const intervalMs = this.salawatSettings.intervalMinutes * 60 * 1000;
    if (nowMs - this.salawatSettings.lastRemindedAt >= intervalMs) {
      return this.triggerSalawatReminder(nowMs);
    }
    return null;
  }

  startScheduler() {
    if (this.schedulerTimer) clearInterval(this.schedulerTimer);
    const tick = () => {
      this.checkPrayerSchedule(new Date());
      this.checkSalawatReminder(Date.now());
    };
    tick();
    this.schedulerTimer = setInterval(tick, 10000);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MizaPrayerCompanion };
}
if (typeof window !== 'undefined') {
  window.MizaPrayerCompanion = MizaPrayerCompanion;
}
