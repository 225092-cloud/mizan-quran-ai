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

    this.trackingData = this.loadTrackingData();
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
}

// Export globally
window.MizaPrayerCompanion = MizaPrayerCompanion;
