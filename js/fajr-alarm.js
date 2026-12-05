/**
 * Mizan: Quran AI - Fajr Awakening System & Smart Alarm Controller
 * 
 * Manages:
 * - Alarm audio ("Allah Yunadeek Saharan" / user audio file / Web Audio spiritual synthesizer)
 * - Interactive test-playback preview in settings with error detection & status feedback
 * - Awakening Challenge state machine (NO standard dismiss button before challenge succeeds)
 * - Video challenge: pauses alarm audio; stops if score >= 4/5; resumes if < 4/5.
 * - Prayer rug photo challenge: pauses alarm audio for 3 minutes; stops on verification; resumes on timeout.
 * - Exact Arabic success message: "ما شاء الله، أحسنت! يلا قوم توضأ وصلّي الفجر، ربنا يتقبّل منك ❤️"
 * - Prevents overlapping audio instances and guarantees clean stop upon success.
 */

class MizaFajrAlarm {
  constructor(videoLibrary) {
    this.videoLibrary = videoLibrary || new MizaVideoLibrary();
    this.audioElement = new Audio();
    this.audioContext = null;
    this.synthOscillator = null;
    this.synthGainNode = null;
    this.isSynthPlaying = false;
    this.isPreviewing = false;

    this.alarmState = 'idle'; // 'idle', 'ringing', 'photo_challenge', 'completed'
    this.alarmPresetMode = localStorage.getItem('miza_fajr_alarm_preset') || 'exact'; // 'exact', 'before_15', 'before_30', 'custom'
    this.alarmTime = localStorage.getItem('miza_fajr_alarm_time') || "05:01";
    this.timezone = localStorage.getItem('miza_fajr_alarm_timezone') || 'Africa/Cairo';
    this.lastCompletedDate = localStorage.getItem('miza_fajr_last_completed_date') || null;
    this.customAudioUrl = localStorage.getItem('miza_custom_alarm_audio') || null;
    this.customAudioName = localStorage.getItem('miza_custom_alarm_name') || null;
    this.audioMode = localStorage.getItem('miza_alarm_audio_mode') || 'nasheed'; // 'nasheed', 'custom', 'synth'

    this.activeSessionVideo = null;
    this.activeSessionQuiz = null;
    this.photoTimer = null;
    this.photoTimeRemaining = 180; // 3 minutes strictly
    this.onAlarmTriggerCallbacks = [];
    this.onAlarmStopCallbacks = [];
    this.onChallengePassedCallbacks = [];

    this.nasheedUrl = localStorage.getItem('miza_fajr_nasheed_url') || "";
    this.initAudioSource();
    this.startClockWatcher();
  }

  /**
   * Initializes audio element and default legal spiritual audio source
   */
  initAudioSource() {
    this.audioElement.loop = true;
    this.audioElement.preload = 'auto';

    if (this.customAudioUrl && this.audioMode === 'custom') {
      this.audioElement.src = this.customAudioUrl;
    } else if (this.audioMode === 'nasheed' && this.nasheedUrl) {
      this.audioElement.src = this.nasheedUrl;
    } else {
      // In offline/browser mode without proprietary remote mp3, Web Audio synthesizer
      // provides an authentic, melodious Bayati/Hijaz spiritual motif that NEVER fails.
      this.audioElement.src = "";
    }
  }

  setAlarmMode(mode) {
    this.audioMode = mode;
    localStorage.setItem('miza_alarm_audio_mode', mode);
    this.initAudioSource();
  }

  /**
   * Sets custom alarm time (HH:mm) and preset mode ('exact', 'before_15', 'before_30', 'custom')
   */
  setAlarmTime(timeString, presetMode = 'custom') {
    this.alarmTime = timeString;
    this.alarmPresetMode = presetMode;
    localStorage.setItem('miza_fajr_alarm_time', timeString);
    localStorage.setItem('miza_fajr_alarm_preset', presetMode);
  }

  setTimezone(tz) {
    if (!tz) return;
    this.timezone = tz;
    localStorage.setItem('miza_fajr_alarm_timezone', tz);
  }

  /**
   * Automatically synchronizes the Fajr alarm time with the fetched Fajr prayer time
   * when using a Fajr-linked preset ('exact', 'before_15', 'before_30').
   */
  syncWithFajrTime(fajrTimeStr) {
    if (!fajrTimeStr || !/^\d{1,2}:\d{2}/.test(fajrTimeStr)) return this.alarmTime;
    if (this.alarmPresetMode === 'custom') return this.alarmTime;

    const [h, m] = fajrTimeStr.split(':').map(Number);
    let offset = 0;
    if (this.alarmPresetMode === 'before_15') offset = -15;
    else if (this.alarmPresetMode === 'before_30') offset = -30;

    let totalMins = h * 60 + m + offset;
    if (totalMins < 0) totalMins += 24 * 60;
    totalMins = totalMins % (24 * 60);

    const newH = String(Math.floor(totalMins / 60)).padStart(2, '0');
    const newM = String(totalMins % 60).padStart(2, '0');
    const synced = `${newH}:${newM}`;
    this.alarmTime = synced;
    localStorage.setItem('miza_fajr_alarm_time', synced);
    return synced;
  }

  /**
   * Sets user custom audio file
   */
  setCustomAudio(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject("لم يتم اختيار أي ملف صوتي.");
      
      // Check audio type
      if (!file.type.startsWith('audio/')) {
        return reject("الملف المحدد ليس ملفاً صوتياً صالحاً (يُرجى اختيار MP3 أو WAV أو M4A).");
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          this.customAudioUrl = e.target.result;
          this.customAudioName = file.name;
          this.audioMode = 'custom';
          localStorage.setItem('miza_custom_alarm_audio', this.customAudioUrl);
          localStorage.setItem('miza_custom_alarm_name', this.customAudioName);
          localStorage.setItem('miza_alarm_audio_mode', 'custom');
          this.audioElement.src = this.customAudioUrl;
          resolve({ success: true, fileName: file.name });
        } catch (err) {
          reject("حجم الملف الصوتي كبير جداً على التخزين المحلي. يرجى اختيار ملف أصغر.");
        }
      };
      reader.onerror = () => reject("حدث خطأ أثناء قراءة الملف الصوتي من جهازك.");
      reader.readAsDataURL(file);
    });
  }

  /**
   * Synthesizes peaceful spiritual melodic chime ("Allah Yunadeek Saharan" melodic motif)
   * using standard Web Audio API for guaranteed cross-browser and zero-network availability.
   * Maqam Bayati / Hijaz dawn motif: D4, Eb4, F#4, G4, A4, Bb4, C5, D5.
   */
  playSpiritualMelody() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      if (!this.audioContext) this.audioContext = new AudioContext();
      if (this.audioContext.state === 'suspended') this.audioContext.resume();

      // Spiritual Bayati / Hijaz dawn melodic contour (الله يناديك سحراً)
      const melody = [
        { note: 293.66, dur: 0.6 }, // D4 - الـ
        { note: 311.13, dur: 0.4 }, // Eb4 - ـله
        { note: 369.99, dur: 0.8 }, // F#4 - ينـ
        { note: 392.00, dur: 0.6 }, // G4 - ـاديـ
        { note: 440.00, dur: 0.9 }, // A4 - ـك
        { note: 392.00, dur: 0.4 }, // G4 - سـ
        { note: 369.99, dur: 0.6 }, // F#4 - ـحـ
        { note: 293.66, dur: 1.2 }  // D4 - ـراً
      ];
      let noteIndex = 0;

      this.isSynthPlaying = true;
      const playNextNote = () => {
        if (!this.isSynthPlaying) return;
        if (this.alarmState !== 'ringing' && !this.isPreviewing) return;

        const current = melody[noteIndex % melody.length];
        const osc = this.audioContext.createOscillator();
        const gain = this.audioContext.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(current.note, this.audioContext.currentTime);

        // Soft bell-like envelope
        gain.gain.setValueAtTime(0.001, this.audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.35, this.audioContext.currentTime + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, this.audioContext.currentTime + current.dur + 0.3);

        osc.connect(gain);
        gain.connect(this.audioContext.destination);

        osc.start();
        osc.stop(this.audioContext.currentTime + current.dur + 0.35);

        noteIndex++;
        const nextDelay = (current.dur + 0.1) * 1000;
        this.synthTimeout = setTimeout(playNextNote, nextDelay);
      };

      playNextNote();
    } catch (e) {
      console.warn("Web Audio synthesizer initialization:", e);
    }
  }

  stopSpiritualMelody() {
    this.isSynthPlaying = false;
    if (this.synthTimeout) clearTimeout(this.synthTimeout);
  }

  /**
   * Stops all active audio instances (both HTML5 audio and Web Audio synthesizer)
   */
  stopAllAudio() {
    this.stopSpiritualMelody();
    try {
      this.audioElement.pause();
      this.audioElement.currentTime = 0;
    } catch (e) {}
  }

  /**
   * Test-playback preview control in settings
   */
  async togglePreview() {
    if (this.isPreviewing) {
      this.stopPreview();
      return { isPlaying: false, message: "تم إيقاف المعاينة الصوتية." };
    }

    // Stop any existing sound
    this.stopAllAudio();
    this.isPreviewing = true;

    if (this.audioMode === 'custom') {
      if (!this.customAudioUrl) {
        this.isPreviewing = false;
        return {
          isPlaying: false,
          error: "لم يتم اختيار ملف صوتي بعد. اضغط على «📁 اختيار ملف صوتي من الجهاز» لاختيار نغمتك المفضلة."
        };
      }
      try {
        this.audioElement.currentTime = 0;
        await this.audioElement.play();
        return { isPlaying: true, message: `جاري تشغيل المعاينة: ${this.customAudioName || 'ملف صوتي مخصص'} 🎵` };
      } catch (err) {
        this.isPreviewing = false;
        return {
          isPlaying: false,
          error: `تعذر تشغيل الملف الصوتي: ${err.message || 'قيود المتصفح أو تنسيق غير مدعوم'}.`
        };
      }
    }

    if (this.audioMode === 'nasheed' && this.nasheedUrl) {
      try {
        this.audioElement.currentTime = 0;
        await this.audioElement.play();
        return { isPlaying: true, message: "جاري تشغيل المعاينة: نشيد «الله يناديك سحراً» 🎵" };
      } catch (err) {
        console.warn("Direct nasheed audio playback failed, falling back to spiritual Bayati motif:", err);
      }
    }

    // For 'nasheed' or 'synth', use the spiritual Bayati melody motif
    try {
      this.playSpiritualMelody();
      const modeLabel = this.audioMode === 'nasheed' ? "نشيد «الله يناديك سحراً» (نغمات روحانية هادئة)" : "نغمة روحانية هادئة (Synthesizer)";
      return { isPlaying: true, message: `جاري تشغيل المعاينة: ${modeLabel} 🎵` };
    } catch (err) {
      this.isPreviewing = false;
      return { isPlaying: false, error: "تعذر تشغيل المعاينة الصوتية." };
    }
  }

  stopPreview() {
    this.isPreviewing = false;
    this.stopAllAudio();
  }

  /**
   * Starts playing the alarm audio when alarm triggers
   */
  playAlarmAudio() {
    this.alarmState = 'ringing';
    this.stopPreview(); // stop preview if was running

    if (this.audioMode === 'custom' && this.customAudioUrl) {
      this.audioElement.currentTime = 0;
      const playPromise = this.audioElement.play();
      if (playPromise !== undefined) {
        playPromise.catch(err => {
          console.warn("Browser autoplay prevented audio element, falling back to Web Audio melody:", err);
          this.playSpiritualMelody();
        });
      }
    } else if (this.audioMode === 'nasheed' && this.nasheedUrl) {
      this.audioElement.currentTime = 0;
      const playPromise = this.audioElement.play();
      if (playPromise !== undefined) {
        playPromise.catch(err => {
          console.warn("Nasheed playback prevented or offline, falling back to Web Audio melody:", err);
          this.playSpiritualMelody();
        });
      }
    } else {
      // 'nasheed' (offline/motif) or 'synth'
      this.playSpiritualMelody();
    }
  }

  /**
   * Pauses alarm audio when challenge starts
   */
  pauseAlarmAudio() {
    this.stopAllAudio();
  }

  /**
   * Resumes alarm audio when challenge is incomplete or failed
   */
  resumeAlarmAudio() {
    if (this.alarmState !== 'completed') {
      this.playAlarmAudio();
    }
  }

  /**
   * Stops the alarm permanently (only when a challenge succeeds)
   */
  stopAlarm() {
    this.alarmState = 'completed';
    const wall = this.getCurrentWallTime();
    this.lastCompletedDate = wall.date;
    localStorage.setItem('miza_fajr_last_completed_date', wall.date);
    this.stopAllAudio();
    if (this.photoTimer) clearInterval(this.photoTimer);
    this.onAlarmStopCallbacks.forEach(cb => cb());
  }

  /**
   * Trigger the alarm manually for testing or when alarm time arrives
   */
  triggerAlarm() {
    this.alarmState = 'ringing';
    this.playAlarmAudio();
    this.onAlarmTriggerCallbacks.forEach(cb => cb());
  }

  /**
   * Watches current time in the configured timezone against configured alarm time
   */
  getCurrentWallTime() {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: this.timezone || 'Africa/Cairo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(new Date());
      const get = (t) => parts.find(p => p.type === t)?.value || '00';
      let hh = get('hour');
      if (hh === '24') hh = '00';
      return {
        date: `${get('year')}-${get('month')}-${get('day')}`,
        time: `${hh}:${get('minute')}`
      };
    } catch {
      const now = new Date();
      return {
        date: now.toISOString().split('T')[0],
        time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      };
    }
  }

  startClockWatcher() {
    setInterval(() => {
      const wall = this.getCurrentWallTime();
      if (this.alarmState === 'completed') {
        if (this.lastCompletedDate && this.lastCompletedDate !== wall.date) {
          this.alarmState = 'idle';
        } else {
          return;
        }
      }

      if (wall.time === this.alarmTime && this.alarmState === 'idle') {
        this.triggerAlarm();
      }
    }, 15000);
  }

  /**
   * Video challenge has been disabled per user request.
   * Only the Prayer Rug Camera Challenge is active.
   */
  async startVideoChallenge() {
    throw new Error('تم تعطيل تحدي الفيديو. يرجى استخدام تحدي تصوير سجادة الصلاة.');
  }

  /**
   * Called when video playback starts successfully -> pauses alarm audio smoothly
   */
  onVideoPlaybackStarted() {
    this.pauseAlarmAudio();
  }

  /**
   * Called when camera preview is ready in photo challenge -> pauses alarm audio
   */
  onPhotoCameraReady() {
    this.pauseAlarmAudio();
  }

  /**
   * Submit Video Quiz Answers:
   * Score rule: >= 4/5 PASSES; <= 3/5 FAILS.
   */
  submitVideoQuiz(userAnswers) {
    if (!this.activeSessionQuiz) {
      throw new Error("لا توجد جلسة اختبار نشطة حالياً.");
    }

    const evaluation = this.videoLibrary.evaluateQuizSubmission(this.activeSessionQuiz, userAnswers);

    if (evaluation.passed) {
      // 4/5 or 5/5 -> SUCCESS!
      this.videoLibrary.recordVideoCompletion(this.activeSessionVideo.id, evaluation.score);
      this.stopAlarm();
      this.onChallengePassedCallbacks.forEach(cb => cb('video', evaluation));
    } else {
      // <= 3/5 -> Resume alarm audio
      this.resumeAlarmAudio();
    }

    return evaluation;
  }

  /**
   * Start Prayer Rug Photo Challenge:
   * 1. Preserves audio until camera preview initializes.
   * 2. Sets up 3-minute timer.
   */
  startPhotoChallenge(onTick, onTimeout) {
    this.alarmState = 'photo_challenge';
    this.photoTimeRemaining = 180; // 3 minutes strictly

    if (this.photoTimer) clearInterval(this.photoTimer);

    this.photoTimer = setInterval(() => {
      this.photoTimeRemaining--;
      if (typeof onTick === 'function') onTick(this.photoTimeRemaining);

      if (this.photoTimeRemaining <= 0) {
        clearInterval(this.photoTimer);
        // Timeout expired -> Resume alarm audio!
        this.resumeAlarmAudio();
        if (typeof onTimeout === 'function') onTimeout();
      }
    }, 1000);

    return {
      instruction: this.getDailyPhotoInstruction(),
      timeRemaining: this.photoTimeRemaining
    };
  }

  /**
   * Daily varied instruction based on current date
   */
  getDailyPhotoInstruction() {
    const dayOfMonth = new Date().getDate();
    const instructions = [
      {
        title: "تصوير السجادة باتجاه القبلة مع محرابها",
        description: "افرد سجادة الصلاة بالكامل باتجاه القبلة والتقط صورة واضحة بزاوية رأسية تظهر فيها نقوش محراب السجادة.",
        guide: "frame_vertical"
      },
      {
        title: "تصوير السجادة مع المصحف الشريف أو المسبحة",
        description: "ضع المصحف الشريف أو مسبحتك بجانب موضع سجودك على السجادة والتقط صورة تجمعهما معاً.",
        guide: "with_marker"
      },
      {
        title: "لقطة أفقية كاملة لسجادة الصلاة",
        description: "التقط صورة أفقية متوازنة تظهر فيها حواف السجادة الأربعة والشراريب بوضوح على أرضية الغرفة.",
        guide: "frame_wide"
      },
      {
        title: "تصوير موضع السجود المضاء بنور الصباح",
        description: "وجّه الكاميرا بزاوية 45 درجة نحو موضع السجود على السجادة بحيث تكون الإضاءة كافية وواضحة.",
        guide: "angle_45"
      }
    ];

    return instructions[dayOfMonth % instructions.length];
  }

  /**
   * Analyzes 160x120 RGBA pixel buffer for prayer rug characteristics:
   * - Adequate lighting (avgBrightness)
   * - Contrast & richness (stdDev)
   * - Woven/ornamental edge density (edgeDensity)
   * - Left-right structural symmetry typical of prayer rugs / mihrab layout (symmetryScore)
   */
  analyzePrayerRugPixels(imgData, width = 160, height = 120) {
    const pixelCount = width * height;
    const gray = new Float32Array(pixelCount);
    let totalBrightness = 0;
    let colorfulPixels = 0;

    for (let p = 0; p < pixelCount; p++) {
      const i = p * 4;
      const r = imgData[i];
      const g = imgData[i + 1];
      const b = imgData[i + 2];
      const lum = (r + g + b) / 3;
      gray[p] = lum;
      totalBrightness += lum;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (maxC - minC >= 18) colorfulPixels++;
    }

    const avgBrightness = totalBrightness / pixelCount;
    let variance = 0;
    for (let p = 0; p < pixelCount; p++) {
      variance += Math.pow(gray[p] - avgBrightness, 2);
    }
    const stdDev = Math.sqrt(variance / pixelCount);

    // Edge / pattern density
    let edgeCount = 0;
    let comparisons = 0;
    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const idx = y * width + x;
        const dx = Math.abs(gray[idx] - gray[idx + 1]);
        const dy = Math.abs(gray[idx] - gray[idx + width]);
        if (dx >= 18 || dy >= 18) edgeCount++;
        comparisons++;
      }
    }
    const edgeDensity = comparisons > 0 ? edgeCount / comparisons : 0;
    const colorRatio = colorfulPixels / pixelCount;

    // Horizontal symmetry (left half vs mirrored right half in central 70% area)
    let symDiffSum = 0;
    let symCount = 0;
    const yStart = Math.floor(height * 0.15);
    const yEnd = Math.floor(height * 0.85);
    const halfW = Math.floor(width / 2);
    for (let y = yStart; y < yEnd; y++) {
      for (let x = Math.floor(width * 0.1); x < halfW; x++) {
        const left = gray[y * width + x];
        const right = gray[y * width + (width - 1 - x)];
        symDiffSum += Math.abs(left - right);
        symCount++;
      }
    }
    const meanSymDiff = symCount > 0 ? symDiffSum / symCount : 255;
    const symmetryScore = Math.max(0, 1 - meanSymDiff / 128);

    return { avgBrightness, stdDev, edgeDensity, colorRatio, symmetryScore };
  }

  /**
   * Calls backend AI Vision (or direct Gemini Vision if server offline) to verify if image is a prayer rug.
   */
  async verifyWithVisionAI(imageDataUrl) {
    const apiKey = (typeof localStorage !== 'undefined' ? localStorage.getItem('miza_gemini_api_key') : null) || null;
    const serverUrl = this.serverBaseUrl || 'http://localhost:3000';

    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;
      const res = await fetch(`${serverUrl}/api/verify-prayer-rug`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: imageDataUrl, mimeType: 'image/jpeg', apiKey }),
        signal: controller ? controller.signal : undefined
      });
      if (timer) clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (data && data.visionAvailable) {
          return data;
        }
      }
    } catch (e) {
      console.warn('Server vision verification unavailable:', e.message);
    }

    // Direct browser Gemini Vision fallback if user has configured miza_gemini_api_key
    if (apiKey && typeof imageDataUrl === 'string' && imageDataUrl.includes('base64,')) {
      const cleanBase64 = imageDataUrl.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
      const prompt = `Look carefully at this photo taken for a Fajr alarm "prayer rug challenge".
Determine whether the photo genuinely shows an Islamic prayer rug / prayer mat (سجادة صلاة / مصلى).
Reject anything that is NOT a real prayer rug (wall, floor, bedsheet, ceiling, hand, face, screen, furniture, blurry/dark image).
Reply ONLY with valid JSON:
{"isPrayerRug": true or false, "confidence": 0.0 to 1.0, "detectedObject": "short description", "reasonArabic": "سبب قصير بالعربية"}`;

      for (const model of ['gemini-2.0-flash', 'gemini-1.5-flash']) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType: 'image/jpeg', data: cleanBase64 } }] }],
              generationConfig: { temperature: 0.1, maxOutputTokens: 300 }
            })
          });
          if (res.ok) {
            const d = await res.json();
            const raw = d?.candidates?.[0]?.content?.parts?.[0]?.text || '';
            const m = raw.match(/\{[\s\S]*\}/);
            if (m) {
              const parsed = JSON.parse(m[0]);
              const conf = typeof parsed.confidence === 'number' ? parsed.confidence : 0;
              const uncertain = parsed.isPrayerRug === true && conf < 0.75;
              return {
                visionAvailable: true,
                model,
                isPrayerRug: parsed.isPrayerRug === true && conf >= 0.75,
                uncertain,
                confidence: conf,
                detectedObject: parsed.detectedObject || '',
                reasonArabic: uncertain
                  ? 'النموذج غير متأكد من وجود سجادة صلاة واضحة في الصورة.'
                  : (parsed.reasonArabic || '')
              };
            }
          }
        } catch (err) {
          console.warn(`Direct Gemini Vision ${model} error:`, err.message);
        }
      }
    }

    return { visionAvailable: false };
  }

  /**
   * Rejects invalid/non-rug photo, resumes alarm audio immediately, and prompts retake.
   */
  rejectPrayerRugPhoto(message, extra = {}) {
    this.resumeAlarmAudio();
    return {
      verified: false,
      allowRetake: true,
      alarmResumed: true,
      message,
      ...extra
    };
  }

  /**
   * Validates captured prayer rug image:
   * 1. Ensures decoded image is present.
   * 2. Fast Canvas pixel & texture/symmetry check (rejects dark, blown-out, flat walls, non-patterned surfaces).
   * 3. AI Vision check when available (confirms the image actually shows a prayer rug with >= 0.75 confidence).
   * If NOT a prayer rug or uncertain: immediately resumes alarm audio and asks user to retake the photo.
   */
  async verifyPrayerRugImage(imageElement) {
    try {
      if (!imageElement || !imageElement.src || ('naturalWidth' in imageElement && imageElement.naturalWidth === 0)) {
        return this.rejectPrayerRugPhoto(
          'الصورة غير مكتملة أو لم يتم تحميلها بعد. تم إعادة تشغيل صوت المنبه، يرجى إعادة التقاط صورة سجادة الصلاة.',
          { reason: 'invalid_image_element' }
        );
      }

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      canvas.width = 160;
      canvas.height = 120;
      ctx.drawImage(imageElement, 0, 0, 160, 120);

      const imgData = ctx.getImageData(0, 0, 160, 120).data;
      const metrics = this.analyzePrayerRugPixels(imgData, 160, 120);

      // Step 1: Reject dark, overexposed, or flat/untextured frames immediately
      if (metrics.avgBrightness < 20 || metrics.avgBrightness > 240 || metrics.stdDev < 18) {
        return this.rejectPrayerRugPhoto(
          'الصورة مظلمة جداً أو غير واضحة ولا تُظهر سجادة الصلاة. تم إعادة تشغيل صوت المنبه، يرجى إعادة التقاط الصورة في إضاءة واضحة.',
          { reason: 'lighting_or_contrast', metrics }
        );
      }

      if (metrics.edgeDensity < 0.08) {
        return this.rejectPrayerRugPhoto(
          'لم يتم رصد نقوش أو تفاصيل سجادة الصلاة في الصورة (تبدو خلفية مسطحة أو ضبابية). تم إعادة تشغيل صوت المنبه، يرجى إعادة التقاط صورة السجادة.',
          { reason: 'low_pattern_density', metrics }
        );
      }

      // Step 2: AI Vision verification (if configured on server or in browser settings)
      const imageDataUrl = (imageElement && imageElement.src && imageElement.src.startsWith('data:image'))
        ? imageElement.src
        : canvas.toDataURL('image/jpeg', 0.85);

      const vision = await this.verifyWithVisionAI(imageDataUrl);
      if (vision && vision.visionAvailable) {
        const lowConfidence = typeof vision.confidence === 'number' && vision.confidence < 0.75;
        if (vision.uncertain || lowConfidence) {
          return this.rejectPrayerRugPhoto(
            `⚠️ الصورة غير مؤكدة (${vision.reasonArabic || 'درجة التأكد غير كافية'}). تم إعادة تشغيل صوت المنبه، يرجى إعادة التقاط صورة أوضح لسجادة الصلاة كاملة.`,
            { reason: 'vision_uncertain', confidence: vision.confidence, detectedObject: vision.detectedObject, metrics }
          );
        }

        if (!vision.isPrayerRug) {
          return this.rejectPrayerRugPhoto(
            `⚠️ الصورة المرفوعة لا تُظهر سجادة صلاة (${vision.reasonArabic || 'محتوى مختلف'}). تم إعادة تشغيل صوت المنبه، يرجى إعادة التقاط صورة حقيقية لسجادة الصلاة.`,
            { reason: 'vision_rejected', detectedObject: vision.detectedObject, metrics }
          );
        }

        if (this.photoTimer) clearInterval(this.photoTimer);
        this.stopAlarm();
        this.onChallengePassedCallbacks.forEach(cb => cb('photo', { ...metrics, visionModel: vision.model, confidence: vision.confidence }));
        return {
          verified: true,
          message: 'تم التحقق من صورة سجادة الصلاة بنجاح!'
        };
      }

      // Step 3: Strict local structural/symmetry fallback when AI Vision is unavailable
      if (metrics.stdDev < 24 || metrics.edgeDensity < 0.12 || metrics.symmetryScore < 0.65 || metrics.colorRatio < 0.08) {
        return this.rejectPrayerRugPhoto(
          'لم يتم التأكد من أن الصورة لسجادة صلاة مفروشة بوضوح. تم إعادة تشغيل صوت المنبه، يرجى فرد السجادة وتصويرها من المنتصف بإعادة التقاط الصورة (أو إضافة مفتاح Gemini في الإعدادات للتحقق البصري الذكي).',
          { reason: 'local_rug_check_failed', metrics }
        );
      }

      if (this.photoTimer) clearInterval(this.photoTimer);
      this.stopAlarm();
      this.onChallengePassedCallbacks.forEach(cb => cb('photo', metrics));

      return {
        verified: true,
        message: 'تم التحقق من سجادة الصلاة بنجاح!'
      };
    } catch (err) {
      console.error('Rug verification error:', err);
      return this.rejectPrayerRugPhoto(
        'حدث خطأ أثناء فحص الصورة. تم إعادة تشغيل صوت المنبه، يرجى إعادة التقاط الصورة.'
      );
    }
  }

  onAlarmTrigger(cb) {
    this.onAlarmTriggerCallbacks.push(cb);
  }

  onAlarmStop(cb) {
    this.onAlarmStopCallbacks.push(cb);
  }

  onChallengePassed(cb) {
    this.onChallengePassedCallbacks.push(cb);
  }
}

// Export globally
window.MizaFajrAlarm = MizaFajrAlarm;
