/**
 * Miza: Quran AI - Audio Player Engine
 * Verse-by-verse continuous audio streaming with synchronization and recitation highlighting.
 */

class MizaAudioPlayer {
  constructor() {
    this.audio = new Audio();
    this.currentReciter = QURAN_DATA.reciters[0]; // Default: Alafasy
    this.currentSurah = 1;
    this.currentAyah = 1;
    this.totalAyahs = 7;
    this.isPlaying = false;
    this.repeatMode = 'continuous'; // 'continuous', 'repeat_ayah', 'repeat_surah'
    this.playbackRate = 1.0;
    this.playRequestId = 0;

    this.onAyahChangeCallback = null;
    this.onStateChangeCallback = null;

    this.initAudioListeners();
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
      // Ignore empty-src resets triggered when switching surahs
      if (!this.audio.getAttribute('src')) return;
      console.warn("Audio stream error:", e);
      this.isPlaying = false;
      if (this.onStateChangeCallback) {
        this.onStateChangeCallback('error', 'تعذر تحميل التلاوة الصوتية لهذه الآية. يرجى التحقق من الاتصال أو تغيير القارئ.');
      }
    });
  }

  setReciter(reciterId) {
    const reciter = QURAN_DATA.reciters.find(r => r.id === reciterId);
    if (reciter) {
      this.currentReciter = reciter;
      if (this.isPlaying) {
        this.play(this.currentSurah, this.currentAyah, this.totalAyahs);
      } else {
        this.audio.removeAttribute('src');
        this.audio.load();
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

  setSurah(surahNum, totalAyahs, ayahNum = 1) {
    const nextSurah = parseInt(surahNum, 10) || 1;
    const nextAyah = parseInt(ayahNum, 10) || 1;
    if (this.currentSurah !== nextSurah) {
      this.playRequestId++;
      this.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    }
    this.currentSurah = nextSurah;
    this.currentAyah = nextAyah;
    if (totalAyahs) this.totalAyahs = totalAyahs;
  }

  getExpectedAudioUrl(surahNum = this.currentSurah, ayahNum = this.currentAyah) {
    if (!this.currentReciter || !this.currentReciter.server) return '';
    return QURAN_DATA.getAudioUrl(this.currentReciter.server, surahNum, ayahNum);
  }

  play(surahNum, ayahNum, totalAyahs) {
    const targetSurah = parseInt(surahNum, 10) || this.currentSurah || 1;
    const targetAyah = parseInt(ayahNum, 10) || 1;
    this.currentSurah = targetSurah;
    this.currentAyah = targetAyah;
    if (totalAyahs) this.totalAyahs = totalAyahs;

    const url = this.getExpectedAudioUrl(targetSurah, targetAyah);
    if (!url) {
      this.isPlaying = false;
      if (this.onStateChangeCallback) {
        this.onStateChangeCallback('error', 'رابط التلاوة غير متاح لهذا القارئ.');
      }
      return;
    }

    const reqId = ++this.playRequestId;
    this.audio.src = url;
    this.audio.playbackRate = this.playbackRate;

    if (this.onAyahChangeCallback) {
      this.onAyahChangeCallback(this.currentSurah, this.currentAyah);
    }

    this.audio.play().then(() => {
      if (reqId !== this.playRequestId) return;
      this.isPlaying = true;
      if (this.onStateChangeCallback) {
        this.onStateChangeCallback('playing');
      }
    }).catch(err => {
      if (reqId !== this.playRequestId) return;
      console.warn("Audio autoplay blocked or stream error:", err);
      this.isPlaying = false;
      if (this.onStateChangeCallback) {
        this.onStateChangeCallback('error', 'تعذر تشغيل الصوت. يرجى المحاولة مرة أخرى أو التحقق من الاتصال.');
      }
    });
  }

  pause() {
    this.audio.pause();
    this.isPlaying = false;
  }

  togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      const expectedUrl = this.getExpectedAudioUrl(this.currentSurah, this.currentAyah);
      const currentAttr = this.audio.getAttribute('src') || '';
      if (currentAttr && currentAttr === expectedUrl) {
        const reqId = ++this.playRequestId;
        this.audio.play().catch(err => {
          if (reqId !== this.playRequestId) return;
          console.warn("Audio resume error:", err);
          this.isPlaying = false;
          if (this.onStateChangeCallback) {
            this.onStateChangeCallback('error', 'تعذر استئناف التلاوة الصوتية.');
          }
        });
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

window.MizaAudioPlayer = MizaAudioPlayer;
