/**
 * Miza: Quran AI - Audio Player Engine
 * Verse-by-verse continuous audio streaming with synchronization and recitation highlighting.
 */

class MizaAudioPlayer {
  constructor() {
    this.audio = new Audio();
    this.currentReciter = (typeof QURAN_DATA !== 'undefined' && QURAN_DATA.reciters) ? QURAN_DATA.reciters[0] : null;
    this.currentSurah = 1;
    this.currentAyah = 1;
    this.totalAyahs = 7;
    this.isPlaying = false;
    this.repeatMode = 'continuous'; // 'continuous', 'repeat_ayah', 'repeat_surah'
    this.playbackRate = 1.0;
    this._triedFallback = false;

    this.onAyahChangeCallback = null;
    this.onStateChangeCallback = null;

    this.initAudioListeners();
  }

  getSurahAyahCount(surahNum) {
    if (typeof QURAN_DATA !== 'undefined' && Array.isArray(QURAN_DATA.surahs)) {
      const meta = QURAN_DATA.surahs.find(s => s.number === Number(surahNum));
      if (meta && meta.numberOfAyahs) return meta.numberOfAyahs;
    }
    return this.totalAyahs || 7;
  }

  initAudioListeners() {
    this.audio.addEventListener('ended', () => {
      this.handleAudioEnded();
    });

    this.audio.addEventListener('play', () => {
      this.isPlaying = true;
      if (this.onStateChangeCallback) this.onStateChangeCallback('playing');
    });

    this.audio.addEventListener('pause', () => {
      this.isPlaying = false;
      if (this.onStateChangeCallback) this.onStateChangeCallback('paused');
    });

    this.audio.addEventListener('error', (e) => {
      console.warn("Audio stream error, trying fallback:", e);
      if (!this._triedFallback && typeof QURAN_DATA !== 'undefined' && QURAN_DATA.reciters?.[0]) {
        this._triedFallback = true;
        const fallbackUrl = QURAN_DATA.getAudioUrl(QURAN_DATA.reciters[0].server, this.currentSurah, this.currentAyah);
        if (this.audio.src !== fallbackUrl) {
          this.audio.src = fallbackUrl;
          this.audio.playbackRate = this.playbackRate;
          this.audio.play().catch(() => {
            this.isPlaying = false;
            if (this.onStateChangeCallback) this.onStateChangeCallback('error');
          });
          return;
        }
      }
      this.isPlaying = false;
      if (this.onStateChangeCallback) this.onStateChangeCallback('error');
    });
  }

  /**
   * Prepares player state for a newly loaded Surah without autoplaying.
   * Ensures pressing Play starts Ayah 1 of the active Surah (not stale Al-Fatihah).
   */
  prepareSurah(surahNum, totalAyahs = null) {
    const sNum = Number(surahNum) || 1;
    const ayahsCount = totalAyahs || this.getSurahAyahCount(sNum);
    if (this.currentSurah !== sNum) {
      this.audio.pause();
      this.isPlaying = false;
      this.currentSurah = sNum;
      this.currentAyah = 1;
      this.totalAyahs = ayahsCount;
      this._triedFallback = false;
      if (this.currentReciter && typeof QURAN_DATA !== 'undefined') {
        this.audio.src = QURAN_DATA.getAudioUrl(this.currentReciter.server, this.currentSurah, this.currentAyah);
      } else {
        this.audio.removeAttribute('src');
      }
      if (this.onStateChangeCallback) this.onStateChangeCallback('paused');
    } else {
      this.totalAyahs = ayahsCount;
    }
  }

  setReciter(reciterId) {
    const reciter = QURAN_DATA.reciters.find(r => r.id === reciterId);
    if (reciter) {
      this.currentReciter = reciter;
      this._triedFallback = false;
      if (this.isPlaying) {
        this.play(this.currentSurah, this.currentAyah, this.totalAyahs);
      } else if (typeof QURAN_DATA !== 'undefined') {
        this.audio.src = QURAN_DATA.getAudioUrl(this.currentReciter.server, this.currentSurah, this.currentAyah);
      }
    }
  }

  setPlaybackRate(rate) {
    this.playbackRate = rate;
    this.audio.playbackRate = rate;
  }

  setRepeatMode(mode) {
    this.repeatMode = mode;
  }

  play(surahNum, ayahNum = 1, totalAyahs = null) {
    const sNum = Number(surahNum) || 1;
    const aNum = Number(ayahNum) || 1;
    this.currentSurah = sNum;
    this.currentAyah = aNum;
    this.totalAyahs = totalAyahs || this.getSurahAyahCount(sNum);
    this._triedFallback = false;

    const url = QURAN_DATA.getAudioUrl(this.currentReciter.server, this.currentSurah, this.currentAyah);

    this.audio.pause();
    this.audio.src = url;
    this.audio.playbackRate = this.playbackRate;

    if (this.onAyahChangeCallback) {
      this.onAyahChangeCallback(this.currentSurah, this.currentAyah);
    }

    const playPromise = this.audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.then(() => {
        this.isPlaying = true;
        if (this.onStateChangeCallback) {
          this.onStateChangeCallback('playing');
        }
      }).catch(err => {
        console.warn("Audio autoplay blocked or stream error:", err);
        this.isPlaying = false;
        if (this.onStateChangeCallback) {
          this.onStateChangeCallback('paused');
        }
      });
    }
    return url;
  }

  pause() {
    this.audio.pause();
    this.isPlaying = false;
  }

  togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      const expectedUrl = (this.currentReciter && typeof QURAN_DATA !== 'undefined')
        ? QURAN_DATA.getAudioUrl(this.currentReciter.server, this.currentSurah, this.currentAyah)
        : '';
      if (this.audio.src && (!expectedUrl || this.audio.src === expectedUrl)) {
        const p = this.audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => this.play(this.currentSurah, this.currentAyah, this.totalAyahs));
        }
      } else {
        this.play(this.currentSurah, this.currentAyah, this.totalAyahs);
      }
    }
  }

  nextAyah() {
    if (this.currentAyah < this.totalAyahs) {
      this.play(this.currentSurah, this.currentAyah + 1, this.totalAyahs);
    } else {
      // Reached end of Surah
      if (this.repeatMode === 'repeat_surah') {
        this.play(this.currentSurah, 1, this.totalAyahs);
      } else {
        this.pause();
      }
    }
  }

  prevAyah() {
    if (this.currentAyah > 1) {
      this.play(this.currentSurah, this.currentAyah - 1, this.totalAyahs);
    }
  }

  handleAudioEnded() {
    if (this.repeatMode === 'repeat_ayah') {
      this.play(this.currentSurah, this.currentAyah, this.totalAyahs);
    } else if (this.currentAyah < this.totalAyahs) {
      this.nextAyah();
    } else if (this.repeatMode === 'repeat_surah') {
      this.play(this.currentSurah, 1, this.totalAyahs);
    } else {
      this.isPlaying = false;
      if (this.onStateChangeCallback) this.onStateChangeCallback('ended');
    }
  }

  onAyahChange(callback) {
    this.onAyahChangeCallback = callback;
  }

  onStateChange(callback) {
    this.onStateChangeCallback = callback;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MizaAudioPlayer };
}
if (typeof window !== 'undefined') {
  window.MizaAudioPlayer = MizaAudioPlayer;
}
