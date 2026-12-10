/**
 * Miza: Quran AI - Prayer Times & 3D Qibla Compass Module
 * Calculates accurate prayer times, next prayer countdown, and Qibla direction.
 *
 * Key guarantees:
 * - Uses Egyptian General Authority of Survey (method=5) and Standard Asr (school=0) for Egypt.
 * - Handles Africa/Cairo timezone & Daylight Saving Time (DST) accurately via Intl.DateTimeFormat.
 * - Persists selected location in localStorage and auto-refreshes when date changes.
 * - Never silently displays fabricated or outdated prayer times if the API fails.
 */

class MizaPrayerQibla {
  constructor() {
    this.storageKey = 'miza_prayer_location';
    this.kaabaLat = 21.422524;
    this.kaabaLng = 39.826182;

    const saved = this.loadSavedLocation();
    this.city = saved.city || 'القاهرة';
    this.country = saved.country || 'مصر';
    this.lat = typeof saved.lat === 'number' ? saved.lat : 30.0444;
    this.lng = typeof saved.lng === 'number' ? saved.lng : 31.2357;
    this.timezone = saved.timezone || this.inferTimezone(this.lat, this.lng, this.city);
    this.method = saved.method || this.inferMethod(this.lat, this.lng, this.city);
    this.school = 0; // Standard (Shafi'i / Maliki / Hanbali — official in Egypt)

    this.qiblaBearing = 135;
    this.timings = null;
    this.lastFetchedDate = null;
    this.lastError = null;
    this.isRefreshing = false;
    this.nextPrayer = null;
    this.countdownTimer = null;
    this.onTimingsUpdatedCallbacks = [];

    this.calculateQiblaBearing();
  }

  loadSavedLocation() {
    try {
      if (typeof localStorage === 'undefined') return {};
      const raw = localStorage.getItem(this.storageKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  saveLocation() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(this.storageKey, JSON.stringify({
        city: this.city,
        country: this.country,
        lat: this.lat,
        lng: this.lng,
        timezone: this.timezone,
        method: this.method,
        school: this.school
      }));
    } catch (e) {
      console.warn('Could not save prayer location:', e);
    }
  }

  isInsideEgypt(lat, lng) {
    return lat >= 22.0 && lat <= 31.8 && lng >= 24.7 && lng <= 37.0;
  }

  inferTimezone(lat, lng, city = '') {
    if (city.includes('القاهرة') || this.isInsideEgypt(lat, lng)) {
      return 'Africa/Cairo';
    }
    if (city.includes('مكة') || city.includes('الرياض')) {
      return 'Asia/Riyadh';
    }
    if (city.includes('القدس')) {
      return 'Asia/Jerusalem';
    }
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';
    } catch {
      return 'Africa/Cairo';
    }
  }

  inferMethod(lat, lng, city = '') {
    if (city.includes('القاهرة') || this.isInsideEgypt(lat, lng)) {
      return 5; // Egyptian General Authority of Survey
    }
    if (city.includes('مكة') || city.includes('الرياض')) {
      return 4; // Umm Al-Qura University, Makkah
    }
    return 5;
  }

  onTimingsUpdated(cb) {
    if (typeof cb === 'function') this.onTimingsUpdatedCallbacks.push(cb);
  }

  /**
   * Returns current wall-clock date & time components in the target IANA timezone (handles DST).
   */
  getWallClockInTimezone(tz = this.timezone, dateObj = new Date()) {
    const targetTz = tz || 'Africa/Cairo';
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: targetTz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }).formatToParts(dateObj);

      const get = (type) => parts.find(p => p.type === type)?.value || '00';
      const day = get('day');
      const month = get('month');
      const year = get('year');
      let hour = parseInt(get('hour'), 10);
      if (hour === 24) hour = 0;
      const minute = parseInt(get('minute'), 10);
      const second = parseInt(get('second'), 10);

      return {
        year: parseInt(year, 10),
        month: parseInt(month, 10),
        day: parseInt(day, 10),
        hour,
        minute,
        second,
        dateKey: `${day}-${month}-${year}`,     // DD-MM-YYYY for AlAdhan API
        isoDate: `${year}-${month}-${day}`,     // YYYY-MM-DD
        timeHHmm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
      };
    } catch {
      const d = dateObj;
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      const hour = d.getHours();
      const minute = d.getMinutes();
      const second = d.getSeconds();
      return {
        year,
        month: d.getMonth() + 1,
        day: d.getDate(),
        hour,
        minute,
        second,
        dateKey: `${day}-${month}-${year}`,
        isoDate: `${year}-${month}-${day}`,
        timeHHmm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
      };
    }
  }

  /**
   * Strips any timezone suffix like " (EET)" or " (+02)" and normalizes to "HH:mm".
   */
  cleanTimeString(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const m = raw.trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const hh = String(parseInt(m[1], 10)).padStart(2, '0');
    const mm = m[2];
    return `${hh}:${mm}`;
  }

  calculateQiblaBearing() {
    const toRad = Math.PI / 180;
    const toDeg = 180 / Math.PI;

    const phi1 = this.lat * toRad;
    const phi2 = this.kaabaLat * toRad;
    const deltaLambda = (this.kaabaLng - this.lng) * toRad;

    const y = Math.sin(deltaLambda);
    const x = Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(deltaLambda);

    const qibla = Math.atan2(y, x) * toDeg;
    this.qiblaBearing = Math.round((qibla + 360) % 360);
    return this.qiblaBearing;
  }

  async setLocation(lat, lng, cityName = '') {
    this.lat = lat;
    this.lng = lng;
    if (cityName) this.city = cityName;
    this.timezone = this.inferTimezone(lat, lng, cityName || this.city);
    this.method = this.inferMethod(lat, lng, cityName || this.city);
    this.saveLocation();
    return await this.fetchTimings(lat, lng, cityName);
  }

  async fetchTimings(lat = this.lat, lng = this.lng, cityName = null) {
    this.lat = lat;
    this.lng = lng;
    if (cityName) this.city = cityName;
    this.timezone = this.inferTimezone(lat, lng, this.city);
    this.method = this.inferMethod(lat, lng, this.city);
    this.calculateQiblaBearing();
    this.saveLocation();

    this.isRefreshing = true;
    try {
      const clock = this.getWallClockInTimezone(this.timezone);
      const tzParam = this.timezone ? `&timezonestring=${encodeURIComponent(this.timezone)}` : '';
      const url = `https://api.aladhan.com/v1/timings/${clock.dateKey}?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&method=${this.method}&school=${this.school}${tzParam}`;

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
      const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (timer) clearTimeout(timer);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      const rawTimings = data?.data?.timings;
      if (!rawTimings) {
        throw new Error('استجابة غير صالحة من خدمة مواقيت الصلاة');
      }

      const normalized = {
        Fajr: this.cleanTimeString(rawTimings.Fajr),
        Sunrise: this.cleanTimeString(rawTimings.Sunrise),
        Dhuhr: this.cleanTimeString(rawTimings.Dhuhr),
        Asr: this.cleanTimeString(rawTimings.Asr),
        Maghrib: this.cleanTimeString(rawTimings.Maghrib),
        Isha: this.cleanTimeString(rawTimings.Isha)
      };

      if (!normalized.Fajr || !normalized.Sunrise || !normalized.Dhuhr || !normalized.Asr || !normalized.Maghrib || !normalized.Isha) {
        throw new Error('بيانات مواقيت الصلاة غير مكتملة');
      }

      if (data?.data?.meta?.timezone) {
        this.timezone = data.data.meta.timezone;
        this.saveLocation();
      }

      this.timings = normalized;
      this.lastFetchedDate = clock.dateKey;
      this.lastError = null;
      this.startCountdown();
      this.onTimingsUpdatedCallbacks.forEach(cb => cb(this.timings, this));
      return this.timings;
    } catch (e) {
      console.warn('Prayer times API error:', e);
      this.timings = null;
      this.lastError = 'تعذر جلب مواقيت الصلاة الحالية. يرجى التحقق من الاتصال بالإنترنت وإعادة المحاولة.';
      this.startCountdown();
      this.onTimingsUpdatedCallbacks.forEach(cb => cb(null, this));
      return null;
    } finally {
      this.isRefreshing = false;
    }
  }

  async detectLocation() {
    return new Promise((resolve) => {
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            const label = this.isInsideEgypt(lat, lng) ? 'موقعي الحالي (مصر)' : 'موقعي الحالي (GPS)';
            await this.fetchTimings(lat, lng, label);
            resolve(true);
          },
          async (err) => {
            console.warn('Geolocation denied or error:', err);
            await this.fetchTimings(this.lat, this.lng, this.city);
            resolve(false);
          },
          { timeout: 10000 }
        );
      } else {
        this.fetchTimings(this.lat, this.lng, this.city).then(() => resolve(false));
      }
    });
  }

  /**
   * Computes next prayer and remaining seconds using the wall clock in this.timezone.
   */
  computeNextPrayerStatus(nowDate = new Date()) {
    if (!this.timings) return null;

    const clock = this.getWallClockInTimezone(this.timezone, nowDate);
    const nowTotalSecs = clock.hour * 3600 + clock.minute * 60 + clock.second;

    const prayers = [
      { name: 'الفجر', key: 'Fajr' },
      { name: 'الشروق', key: 'Sunrise' },
      { name: 'الظهر', key: 'Dhuhr' },
      { name: 'العصر', key: 'Asr' },
      { name: 'المغرب', key: 'Maghrib' },
      { name: 'العشاء', key: 'Isha' }
    ];

    let nextName = 'الفجر';
    let diffSecs = null;

    for (const p of prayers) {
      const clean = this.cleanTimeString(this.timings[p.key]);
      if (!clean) continue;
      const [h, m] = clean.split(':').map(Number);
      const targetSecs = h * 3600 + m * 60;
      if (targetSecs > nowTotalSecs) {
        nextName = p.name;
        diffSecs = targetSecs - nowTotalSecs;
        break;
      }
    }

    if (diffSecs === null) {
      const fajrClean = this.cleanTimeString(this.timings.Fajr);
      if (fajrClean) {
        const [fh, fm] = fajrClean.split(':').map(Number);
        diffSecs = (24 * 3600 - nowTotalSecs) + (fh * 3600 + fm * 60);
        nextName = 'الفجر';
      } else {
        diffSecs = 0;
      }
    }

    const h = String(Math.floor(diffSecs / 3600)).padStart(2, '0');
    const m = String(Math.floor((diffSecs % 3600) / 60)).padStart(2, '0');
    const s = String(diffSecs % 60).padStart(2, '0');

    return {
      nextPrayerName: nextName,
      countdown: `${h}:${m}:${s}`,
      diffSecs,
      currentDateKey: clock.dateKey
    };
  }

  startCountdown() {
    if (this.countdownTimer) clearInterval(this.countdownTimer);

    const update = () => {
      const cdDisplay = typeof document !== 'undefined' ? document.getElementById('next-prayer-countdown') : null;
      const nameDisplay = typeof document !== 'undefined' ? document.getElementById('next-prayer-name') : null;

      if (!this.timings) {
        if (cdDisplay) cdDisplay.textContent = '--:--:--';
        if (nameDisplay) nameDisplay.textContent = this.lastError ? 'تعذر تحديث المواقيت:' : 'جاري تحميل المواقيت...';
        return;
      }

      const status = this.computeNextPrayerStatus(new Date());
      if (!status) return;

      // Auto-refresh when the date rolls over in target timezone
      if (this.lastFetchedDate && status.currentDateKey !== this.lastFetchedDate && !this.isRefreshing) {
        this.fetchTimings(this.lat, this.lng, this.city);
      }

      this.nextPrayer = status.nextPrayerName;
      if (cdDisplay) cdDisplay.textContent = status.countdown;
      if (nameDisplay) nameDisplay.textContent = `المتبقي على ${status.nextPrayerName === 'الشروق' ? 'وقت' : 'أذان'} ${status.nextPrayerName}:`;
    };

    update();
    this.countdownTimer = setInterval(update, 1000);
  }

  async requestCompassPermission() {
    if (typeof window === 'undefined' || !window.DeviceOrientationEvent) {
      return { granted: false, reason: 'unsupported' };
    }
    if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const res = await window.DeviceOrientationEvent.requestPermission();
        return { granted: res === 'granted', reason: res };
      } catch (err) {
        return { granted: false, reason: err.message || 'denied' };
      }
    }
    return { granted: true, reason: 'not_required' };
  }

  initCompassListener(onBearingCallback) {
    if (typeof window === 'undefined' || !window.DeviceOrientationEvent) {
      if (onBearingCallback) {
        onBearingCallback(this.qiblaBearing, this.qiblaBearing, { supported: false, isAbsolute: false });
      }
      return;
    }

    const handleOrientation = (event) => {
      let heading = null;
      let isAbsolute = false;

      if (typeof event.webkitCompassHeading === 'number' && !Number.isNaN(event.webkitCompassHeading)) {
        heading = event.webkitCompassHeading;
        isAbsolute = true;
      } else if (typeof event.alpha === 'number' && !Number.isNaN(event.alpha)) {
        // Standard DeviceOrientation alpha increases counter-clockwise from North
        heading = (360 - event.alpha) % 360;
        isAbsolute = Boolean(event.absolute);
      }

      if (heading !== null && onBearingCallback) {
        const needleAngle = Math.round((this.qiblaBearing - heading + 360) % 360);
        onBearingCallback(needleAngle, this.qiblaBearing, {
          supported: true,
          isAbsolute,
          heading: Math.round(heading)
        });
      }
    };

    if ('ondeviceorientationabsolute' in window) {
      window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    } else {
      window.addEventListener('deviceorientation', handleOrientation, true);
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MizaPrayerQibla };
}
if (typeof window !== 'undefined') {
  window.MizaPrayerQibla = MizaPrayerQibla;
}
