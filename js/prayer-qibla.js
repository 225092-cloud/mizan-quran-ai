/**
 * Miza: Quran AI - Prayer Times & 3D Qibla Compass Module
 * Calculates accurate prayer times, next prayer countdown, and Qibla direction.
 */

class MizaPrayerQibla {
  constructor() {
    this.city = "القاهرة";
    this.country = "مصر";
    this.lat = 30.0444;
    this.lng = 31.2357;
    this.kaabaLat = 21.422524;
    this.kaabaLng = 39.826182;
    this.qiblaBearing = 135; // Default Cairo to Makkah
    this.timings = null;
    this.nextPrayer = null;
    this.countdownTimer = null;

    this.calculateQiblaBearing();
  }

  calculateQiblaBearing() {
    const toRad = Math.PI / 180;
    const toDeg = 180 / Math.PI;

    const phi1 = this.lat * toRad;
    const phi2 = this.kaabaLat * toRad;
    const deltaLambda = (this.kaabaLng - this.lng) * toRad;

    const y = Math.sin(deltaLambda);
    const x = Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(deltaLambda);

    let qibla = Math.atan2(y, x) * toDeg;
    this.qiblaBearing = Math.round((qibla + 360) % 360);
    return this.qiblaBearing;
  }

  async fetchTimings(lat = this.lat, lng = this.lng) {
    this.lat = lat;
    this.lng = lng;
    this.calculateQiblaBearing();

    try {
      const today = new Date();
      const timestamp = Math.floor(today.getTime() / 1000);
      const url = `https://api.aladhan.com/v1/timings/${timestamp}?latitude=${lat}&longitude=${lng}&method=5`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Could not fetch timings");
      const data = await res.json();
      this.timings = data.data.timings;
      this.startCountdown();
      return this.timings;
    } catch (e) {
      console.warn("Using default prayer timings:", e);
      this.timings = {
        Fajr: "04:35",
        Sunrise: "06:00",
        Dhuhr: "11:55",
        Asr: "15:15",
        Maghrib: "17:45",
        Isha: "19:05"
      };
      this.startCountdown();
      return this.timings;
    }
  }

  async detectLocation() {
    return new Promise((resolve) => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            await this.fetchTimings(lat, lng);
            resolve(true);
          },
          (err) => {
            console.warn("Geolocation denied or error:", err);
            this.fetchTimings(this.lat, this.lng);
            resolve(false);
          }
        );
      } else {
        this.fetchTimings(this.lat, this.lng);
        resolve(false);
      }
    });
  }

  startCountdown() {
    if (this.countdownTimer) clearInterval(this.countdownTimer);

    const update = () => {
      if (!this.timings) return;
      const now = new Date();
      const prayers = [
        { name: "الفجر", key: "Fajr" },
        { name: "الظهر", key: "Dhuhr" },
        { name: "العصر", key: "Asr" },
        { name: "المغرب", key: "Maghrib" },
        { name: "العشاء", key: "Isha" }
      ];

      let targetTime = null;
      let nextPrayerName = "";

      for (const p of prayers) {
        const timeStr = this.timings[p.key];
        if (!timeStr) continue;
        const [hours, mins] = timeStr.split(':').map(Number);
        const pDate = new Date();
        pDate.setHours(hours, mins, 0, 0);

        if (pDate > now) {
          targetTime = pDate;
          nextPrayerName = p.name;
          break;
        }
      }

      // If all passed today, next is Fajr tomorrow
      if (!targetTime) {
        const [hours, mins] = (this.timings.Fajr || "04:35").split(':').map(Number);
        targetTime = new Date();
        targetTime.setDate(targetTime.getDate() + 1);
        targetTime.setHours(hours, mins, 0, 0);
        nextPrayerName = "الفجر";
      }

      const diffMs = targetTime - now;
      const diffSecs = Math.max(0, Math.floor(diffMs / 1000));
      const h = String(Math.floor(diffSecs / 3600)).padStart(2, '0');
      const m = String(Math.floor((diffSecs % 3600) / 60)).padStart(2, '0');
      const s = String(diffSecs % 60).padStart(2, '0');

      const cdDisplay = document.getElementById('next-prayer-countdown');
      const nameDisplay = document.getElementById('next-prayer-name');
      if (cdDisplay) cdDisplay.textContent = `${h}:${m}:${s}`;
      if (nameDisplay) nameDisplay.textContent = `المتبقي على أذان ${nextPrayerName}:`;
    };

    update();
    this.countdownTimer = setInterval(update, 1000);
  }

  initCompassListener(onBearingCallback) {
    if (window.DeviceOrientationEvent) {
      window.addEventListener('deviceorientation', (event) => {
        let heading = event.alpha;
        if (event.webkitCompassHeading) {
          heading = event.webkitCompassHeading; // iOS Safari
        }
        if (heading != null && onBearingCallback) {
          // Needle points towards Qibla relative to heading
          const needleAngle = (this.qiblaBearing - heading + 360) % 360;
          onBearingCallback(needleAngle, this.qiblaBearing);
        }
      });
    }
  }
}

window.MizaPrayerQibla = MizaPrayerQibla;
