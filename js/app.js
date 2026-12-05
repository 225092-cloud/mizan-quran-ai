/**
 * Miza: Quran AI - Main Application Controller
 * Coordinates UI views, audio synchronization, AI chat, quizzes, and state.
 */

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Core Engines
  const audioPlayer = new MizaAudioPlayer();
  const aiAssistant = new MizaAIAssistant();
  const khatmahPlanner = new MizaKhatmahPlanner();
  const hifdhAssistant = new MizaHifdhAssistant();
  const surahQuiz = new MizaSurahQuiz();
  const cardStudio = new MizaCardStudio();
  const voiceRecognition = new MizaVoiceRecognition();
  const prayerQibla = new MizaPrayerQibla();
  const videoLibrary = new MizaVideoLibrary();
  const fajrAlarm = new MizaFajrAlarm(videoLibrary);
  const prayerCompanion = new MizaPrayerCompanion(prayerQibla, fajrAlarm);

  // Application State
  const state = {
    currentSection: 'ai-chat', // Exactly 3: 'quran', 'ai-chat', 'prayer' (ai-chat is default homepage)
    currentTab: 'ai-chat',
    currentSurahNumber: 1,
    currentSurahData: null,
    currentAyahNumber: 1,
    readingMode: 'study', // 'study' or 'mushaf'
    fontSize: 28, // px for quran text
    themeMode: localStorage.getItem('miza_theme_mode') || 'auto', // 'auto', 'light', 'dark'
    isDarkMode: false, // dynamically computed
    hifdhMaskActive: false,
    tasbeehCount: 0,
    tasbeehTarget: 33,
    activeAthkarCategory: 'sabah',
    activeQuizSession: null,
    selectedQuizAnswers: {},
    currentVideoLesson: null
  };

  // DOM Elements Cache
  const elements = {
    // Header & Drawer Controls
    headerBrandLogo: document.getElementById('header-brand-logo'),
    currentSectionIcon: document.getElementById('current-section-icon'),
    currentSectionLabel: document.getElementById('current-section-label'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    themeToggleIcon: document.getElementById('theme-toggle-icon'),
    hamburgerMenuBtn: document.getElementById('hamburger-menu-btn'),
    
    // Hamburger Drawer Panel
    drawerOverlay: document.getElementById('drawer-overlay'),
    drawerPanel: document.getElementById('drawer-panel'),
    closeDrawerBtn: document.getElementById('close-drawer-btn'),
    mainNavItems: document.querySelectorAll('.main-nav-item'),
    drawerThemeToggle: document.getElementById('drawer-theme-toggle'),
    drawerThemeIcon: document.getElementById('drawer-theme-icon'),
    drawerThemeText: document.getElementById('drawer-theme-text'),

    // Main Panels
    tabContents: document.querySelectorAll('.tab-content-panel'),
    surahListContainer: document.getElementById('surah-list-container'),
    surahSearchInput: document.getElementById('surah-search-input'),
    quranContentArea: document.getElementById('quran-content-area'),
    currentSurahTitle: document.getElementById('current-surah-title'),
    surahInfoBadge: document.getElementById('surah-info-badge'),
    readingModeToggleBtn: document.getElementById('toggle-reading-mode-btn'),
    
    // Audio Player Elements
    audioPlayerBar: document.getElementById('audio-player-bar'),
    audioPlayBtn: document.getElementById('audio-play-btn'),
    audioPrevBtn: document.getElementById('audio-prev-btn'),
    audioNextBtn: document.getElementById('audio-next-btn'),
    audioReciterSelect: document.getElementById('audio-reciter-select'),
    audioSpeedSelect: document.getElementById('audio-speed-select'),
    audioSurahTitle: document.getElementById('audio-surah-title'),
    audioAyahNumber: document.getElementById('audio-ayah-number'),
    audioWaveVisual: document.getElementById('audio-wave-visual'),
    audioToggleCollapseBtn: document.getElementById('audio-toggle-collapse-btn'),
    audioMiniPill: document.getElementById('audio-mini-pill'),
    audioExpandPillBtn: document.getElementById('audio-expand-pill-btn'),

    // AI Chat Elements
    aiChatMessages: document.getElementById('ai-chat-messages'),
    aiChatInput: document.getElementById('ai-chat-input'),
    aiChatSendBtn: document.getElementById('ai-chat-send-btn'),
    aiPromptChips: document.querySelectorAll('.ai-prompt-chip'),

    // Semantic Search Elements
    semanticSearchInput: document.getElementById('semantic-search-input'),
    semanticSearchBtn: document.getElementById('semantic-search-btn'),
    semanticResultsContainer: document.getElementById('semantic-results-container'),
    emotionQuickPills: document.querySelectorAll('.emotion-pill'),

    // Surah-Based Quran Quiz Elements
    surahQuizSelectionScreen: document.getElementById('surah-quiz-selection-screen'),
    surahQuizActiveScreen: document.getElementById('surah-quiz-active-screen'),
    surahQuizResultsScreen: document.getElementById('surah-quiz-results-screen'),
    quizSurahSearchInput: document.getElementById('quiz-surah-search-input'),
    quizSurahsGrid: document.getElementById('quiz-surahs-grid'),
    quizActiveSurahTitle: document.getElementById('quiz-active-surah-title'),
    quizActiveSurahBadge: document.getElementById('quiz-active-surah-badge'),
    quizModeQuickBtn: document.getElementById('quiz-mode-quick-btn'),
    quizModeCompBtn: document.getElementById('quiz-mode-comp-btn'),
    quizBackToSurahsBtn: document.getElementById('quiz-back-to-surahs-btn'),
    quizProgressText: document.getElementById('quiz-progress-text'),
    quizProgressPct: document.getElementById('quiz-progress-pct'),
    quizProgressBarFill: document.getElementById('quiz-progress-bar-fill'),
    quizQuestionsList: document.getElementById('quiz-questions-list'),
    quizUnansweredWarning: document.getElementById('quiz-unanswered-warning'),
    quizSubmitAnswersBtn: document.getElementById('quiz-submit-answers-btn'),
    quizResultsScore: document.getElementById('quiz-results-score'),
    quizResultsPercentage: document.getElementById('quiz-results-percentage'),
    quizResultsEncouragement: document.getElementById('quiz-results-encouragement'),
    quizRetakeBtn: document.getElementById('quiz-retake-btn'),
    quizChooseAnotherBtn: document.getElementById('quiz-choose-another-btn'),
    quizReviewList: document.getElementById('quiz-review-list'),
    hifdhMaskToggleBtn: document.getElementById('hifdh-mask-toggle-btn'),

    // Khatmah Elements
    khatmahProgressPct: document.getElementById('khatmah-progress-pct'),
    khatmahProgressBar: document.getElementById('khatmah-progress-bar'),
    khatmahPagesCount: document.getElementById('khatmah-pages-count'),
    khatmahTargetDaysSelect: document.getElementById('khatmah-target-days-select'),
    khatmahDailyTarget: document.getElementById('khatmah-daily-target'),
    khatmahPerPrayer: document.getElementById('khatmah-per-prayer'),
    khatmahAddPageBtn: document.getElementById('khatmah-add-page-btn'),
    khatmahMinusPageBtn: document.getElementById('khatmah-minus-page-btn'),
    khatmahResetBtn: document.getElementById('khatmah-reset-btn'),
    bookmarksListContainer: document.getElementById('bookmarks-list-container'),

    // Athkar & Tasbeeh
    athkarTabs: document.querySelectorAll('.athkar-tab-btn'),
    athkarListContainer: document.getElementById('athkar-list-container'),
    tasbeehCounterDisplay: document.getElementById('tasbeeh-counter-display'),
    tasbeehClickBtn: document.getElementById('tasbeeh-click-btn'),
    tasbeehResetBtn: document.getElementById('tasbeeh-reset-btn'),

    // Fajr Alarm & Tracker Elements
    fajrAlarmTimeInput: document.getElementById('fajr-alarm-time-input'),
    saveAlarmTimeBtn: document.getElementById('save-alarm-time-btn'),
    presetFajrExact: document.getElementById('preset-fajr-exact'),
    presetFajr15: document.getElementById('preset-fajr-15'),
    presetFajr30: document.getElementById('preset-fajr-30'),
    alarmSoundSelect: document.getElementById('alarm-sound-select'),
    customAudioBox: document.getElementById('custom-audio-box'),
    customAlarmAudioInput: document.getElementById('custom-alarm-audio-input'),
    triggerCustomAudioUploadBtn: document.getElementById('trigger-custom-audio-upload-btn'),
    customAudioFilename: document.getElementById('custom-audio-filename'),
    previewAlarmAudioBtn: document.getElementById('preview-alarm-audio-btn'),
    previewAlarmAudioIcon: document.getElementById('preview-alarm-audio-icon'),
    previewAlarmAudioText: document.getElementById('preview-alarm-audio-text'),
    alarmAudioStatus: document.getElementById('alarm-audio-status'),
    testFajrAlarmBtn: document.getElementById('test-fajr-alarm-btn'),

    // Prayer Tracker
    trackerFajr: document.getElementById('track-fajr'),
    trackerDhuhr: document.getElementById('track-dhuhr'),
    trackerAsr: document.getElementById('track-asr'),
    trackerMaghrib: document.getElementById('track-maghrib'),
    trackerIsha: document.getElementById('track-isha'),
    trackerSunan: document.getElementById('track-sunan'),
    trackerStreakDays: document.getElementById('tracker-streak-days'),
    trackerWeeklyPct: document.getElementById('tracker-weekly-pct'),
    trackerWeeklySub: document.getElementById('tracker-weekly-sub'),
    trackerWeekBadges: document.getElementById('tracker-week-badges'),

    // Fajr Awakening Modals
    fajrChallengeModal: document.getElementById('fajr-challenge-modal'),
    startVideoChallengeBtn: document.getElementById('start-video-challenge-btn'),
    startPhotoChallengeBtn: document.getElementById('start-photo-challenge-btn'),

    videoQuizModal: document.getElementById('video-quiz-modal'),
    videoModalTitle: document.getElementById('video-modal-title'),
    videoModalPublisher: document.getElementById('video-modal-publisher'),
    videoModalDuration: document.getElementById('video-modal-duration'),
    videoEmbedContainer: document.getElementById('video-embed-container'),
    videoChallengePlayer: document.getElementById('video-challenge-player'),
    videoChallengeIframe: document.getElementById('video-challenge-iframe'),
    videoLoadingIndicator: document.getElementById('video-loading-indicator'),
    videoPlayBtnOverlay: document.getElementById('video-play-btn-overlay'),
    videoErrorOverlay: document.getElementById('video-error-overlay'),
    videoErrorMessage: document.getElementById('video-error-message'),
    videoRetryBtn: document.getElementById('video-retry-btn'),
    videoExternalLink: document.getElementById('video-external-link'),
    videoQuizQuestionsList: document.getElementById('video-quiz-questions-list'),
    videoQuizFeedback: document.getElementById('video-quiz-feedback'),
    switchToPhotoFromVideoBtn: document.getElementById('switch-to-photo-from-video-btn'),
    submitVideoQuizBtn: document.getElementById('submit-video-quiz-btn'),

    photoChallengeModal: document.getElementById('photo-challenge-modal'),
    photoTimerCountdownDisplay: document.getElementById('photo-timer-countdown-display'),
    photoInstructionTitle: document.getElementById('photo-instruction-title'),
    photoInstructionDesc: document.getElementById('photo-instruction-desc'),
    cameraViewfinderContainer: document.getElementById('camera-viewfinder-container'),
    prayerRugCameraStream: document.getElementById('prayer-rug-camera-stream'),
    photoEmptyPlaceholder: document.getElementById('photo-empty-placeholder'),
    prayerRugPreviewImg: document.getElementById('prayer-rug-preview-img'),
    cameraPermissionError: document.getElementById('camera-permission-error'),
    cameraRetryPermBtn: document.getElementById('camera-retry-perm-btn'),
    triggerCameraCaptureBtn: document.getElementById('trigger-camera-capture-btn'),
    cameraActionIcon: document.getElementById('camera-action-icon'),
    cameraActionText: document.getElementById('camera-action-text'),
    retakeCameraPhotoBtn: document.getElementById('retake-camera-photo-btn'),
    photoVerificationFeedback: document.getElementById('photo-verification-feedback'),
    switchToVideoFromPhotoBtn: document.getElementById('switch-to-video-from-photo-btn'),
    verifyPrayerRugBtn: document.getElementById('verify-prayer-rug-btn'),

    successCelebrationModal: document.getElementById('success-celebration-modal'),
    successLogFajrCb: document.getElementById('success-log-fajr-cb'),
    successReturnToCompanionBtn: document.getElementById('success-return-to-companion-btn'),
    successAskAiFollowupBtn: document.getElementById('success-ask-ai-followup-btn'),

    // Settings Modal & Theme Controls
    settingsModal: document.getElementById('settings-modal'),
    openSettingsBtn: document.getElementById('open-settings-btn'),
    closeSettingsBtn: document.getElementById('close-settings-btn'),
    themeModeAutoBtn: document.getElementById('theme-mode-auto-btn'),
    themeModeLightBtn: document.getElementById('theme-mode-light-btn'),
    themeModeDarkBtn: document.getElementById('theme-mode-dark-btn'),
    themeModeDescription: document.getElementById('theme-mode-description'),
    saveSettingsBtn: document.getElementById('save-settings-btn'),
    geminiApiKeyInput: document.getElementById('gemini-api-key-input'),
    fontSizeSlider: document.getElementById('font-size-slider'),
    fontSizeValue: document.getElementById('font-size-value'),
    closeCardStudioBtn: document.getElementById('close-card-studio-btn')
  };

  // ==========================================
  // AUTOMATIC MORNING & EVENING LIGHTING SYSTEM
  // ==========================================
  function calculateSunTimes() {
    // 1. Check prayerQibla timings if available (Sunrise and Maghrib)
    if (prayerQibla && prayerQibla.timings && prayerQibla.timings.Sunrise && prayerQibla.timings.Maghrib) {
      const [sh, sm] = prayerQibla.timings.Sunrise.split(':').map(Number);
      const [mh, mm] = prayerQibla.timings.Maghrib.split(':').map(Number);
      if (!isNaN(sh) && !isNaN(sm) && !isNaN(mh) && !isNaN(mm)) {
        return {
          sunriseMins: sh * 60 + sm,
          sunsetMins: mh * 60 + mm,
          source: 'prayerQibla'
        };
      }
    }

    // 2. Astronomical solar calculation based on latitude and day of year
    try {
      const now = new Date();
      const startOfYear = new Date(now.getFullYear(), 0, 0);
      const diff = now - startOfYear;
      const oneDay = 1000 * 60 * 60 * 24;
      const dayOfYear = Math.floor(diff / oneDay);
      
      const lat = (prayerQibla && prayerQibla.lat) || 30.0444; // Default Cairo / Middle East latitude
      const declination = 23.45 * Math.sin(((284 + dayOfYear) / 365) * 2 * Math.PI) * (Math.PI / 180);
      const latRad = lat * (Math.PI / 180);
      
      const cosH = (Math.sin(-0.833 * Math.PI / 180) - Math.sin(latRad) * Math.sin(declination)) /
                   (Math.cos(latRad) * Math.cos(declination));
                   
      if (cosH >= -1 && cosH <= 1) {
        const hourAngleDeg = Math.acos(cosH) * (180 / Math.PI);
        const solarNoonMins = 12 * 60;
        const halfDayMins = (hourAngleDeg / 15) * 60;
        return {
          sunriseMins: Math.round(solarNoonMins - halfDayMins),
          sunsetMins: Math.round(solarNoonMins + halfDayMins),
          source: 'solarCalculation'
        };
      }
    } catch (e) {
      console.warn("Solar calculation exception:", e);
    }

    // 3. Configurable Fallback standard local times (Sunrise 06:00 AM, Sunset 18:00 PM)
    return {
      sunriseMins: 6 * 60,
      sunsetMins: 18 * 60,
      source: 'fallback'
    };
  }

  function isDaytimeNow() {
    const sunTimes = calculateSunTimes();
    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();
    return currentMins >= sunTimes.sunriseMins && currentMins < sunTimes.sunsetMins;
  }

  function applyThemeMode(mode, savePreference = true) {
    state.themeMode = mode;
    if (savePreference) {
      localStorage.setItem('miza_theme_mode', mode);
    }

    let isDark = false;
    if (mode === 'auto') {
      const daytime = isDaytimeNow();
      isDark = !daytime; // Light around sunrise, Dark around sunset
    } else if (mode === 'dark') {
      isDark = true;
    } else if (mode === 'light') {
      isDark = false;
    }

    state.isDarkMode = isDark;
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }

    // Update Header & Drawer UI Indicators
    if (mode === 'auto') {
      if (elements.themeToggleIcon) elements.themeToggleIcon.textContent = '⚡';
      if (elements.themeToggleBtn) {
        elements.themeToggleBtn.title = `نظام الإضاءة التلقائي (${isDark ? 'مسائي حاليًا حسب الغروب' : 'صباحي حاليًا حسب الشروق'}) — انقر للتبديل اليدوي`;
      }
      if (elements.drawerThemeIcon) elements.drawerThemeIcon.textContent = '⚡';
      if (elements.drawerThemeText) {
        elements.drawerThemeText.textContent = `تلقائي (${isDark ? 'مسائي' : 'صباحي'})`;
      }
    } else if (mode === 'light') {
      if (elements.themeToggleIcon) elements.themeToggleIcon.textContent = '☀️';
      if (elements.themeToggleBtn) elements.themeToggleBtn.title = 'المظهر الصباحي الفاتح (يدوي) — انقر للتبديل';
      if (elements.drawerThemeIcon) elements.drawerThemeIcon.textContent = '☀️';
      if (elements.drawerThemeText) elements.drawerThemeText.textContent = 'الوضع الصباحي';
    } else {
      if (elements.themeToggleIcon) elements.themeToggleIcon.textContent = '🌙';
      if (elements.themeToggleBtn) elements.themeToggleBtn.title = 'المظهر المسائي الداكن (يدوي) — انقر للتبديل';
      if (elements.drawerThemeIcon) elements.drawerThemeIcon.textContent = '🌙';
      if (elements.drawerThemeText) elements.drawerThemeText.textContent = 'الوضع المسائي';
    }

    // Update Settings Modal Options Styling
    const updateOptionBtn = (btn, isSelected) => {
      if (!btn) return;
      if (isSelected) {
        btn.className = "theme-mode-option-btn p-2.5 rounded-xl border text-xs font-bold transition flex flex-col items-center gap-1 cursor-pointer bg-emerald-800 border-amber-400 text-amber-200 shadow-md";
      } else {
        btn.className = "theme-mode-option-btn p-2.5 rounded-xl border text-xs font-bold transition flex flex-col items-center gap-1 cursor-pointer bg-emerald-950/80 border-emerald-800 text-emerald-300 hover:bg-emerald-900/60";
      }
    };

    updateOptionBtn(elements.themeModeAutoBtn, mode === 'auto');
    updateOptionBtn(elements.themeModeLightBtn, mode === 'light');
    updateOptionBtn(elements.themeModeDarkBtn, mode === 'dark');

    if (elements.themeModeDescription) {
      if (mode === 'auto') {
        const sun = calculateSunTimes();
        const sh = String(Math.floor(sun.sunriseMins / 60)).padStart(2, '0');
        const sm = String(sun.sunriseMins % 60).padStart(2, '0');
        const mh = String(Math.floor(sun.sunsetMins / 60)).padStart(2, '0');
        const mm = String(sun.sunsetMins % 60).padStart(2, '0');
        elements.themeModeDescription.textContent = `الوضع التلقائي نشط: تفعيل المظهر الصباحي عند شروق الشمس (~${sh}:${sm})، والمسائي عند غروبها (~${mh}:${mm}) حسب توقيتك المحلي.`;
      } else if (mode === 'light') {
        elements.themeModeDescription.textContent = `المظهر الصباحي الفاتح مفعّل يدويًا (سيظل نشطًا حتى تعيد اختيار الوضع التلقائي).`;
      } else {
        elements.themeModeDescription.textContent = `المظهر المسائي الداكن مفعّل يدويًا (سيظل نشطًا حتى تعيد اختيار الوضع التلقائي).`;
      }
    }
  }

  // Initialize theme mode
  applyThemeMode(state.themeMode, false);

  // Cycle toggle: auto -> light -> dark -> auto
  function cycleTheme() {
    if (state.themeMode === 'auto') {
      applyThemeMode('light');
    } else if (state.themeMode === 'light') {
      applyThemeMode('dark');
    } else {
      applyThemeMode('auto');
    }
  }

  elements.themeToggleBtn?.addEventListener('click', cycleTheme);
  elements.drawerThemeToggle?.addEventListener('click', cycleTheme);

  // Settings modal theme mode buttons
  elements.themeModeAutoBtn?.addEventListener('click', () => applyThemeMode('auto'));
  elements.themeModeLightBtn?.addEventListener('click', () => applyThemeMode('light'));
  elements.themeModeDarkBtn?.addEventListener('click', () => applyThemeMode('dark'));

  // Auto-update theme when tab becomes visible or on 60s interval
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.themeMode === 'auto') {
      applyThemeMode('auto', false);
    }
  });

  setInterval(() => {
    if (state.themeMode === 'auto') {
      applyThemeMode('auto', false);
    }
  }, 60000);

  // ==========================================
  // HAMBURGER MENU DRAWER CONTROLS
  // ==========================================
  function openDrawer() {
    elements.drawerOverlay?.classList.remove('opacity-0', 'pointer-events-none');
    elements.drawerOverlay?.classList.add('opacity-100', 'pointer-events-auto');
    elements.drawerPanel?.classList.remove('translate-x-full');
    elements.drawerPanel?.classList.add('translate-x-0');
  }

  function closeDrawer() {
    elements.drawerOverlay?.classList.add('opacity-0', 'pointer-events-none');
    elements.drawerOverlay?.classList.remove('opacity-100', 'pointer-events-auto');
    elements.drawerPanel?.classList.add('translate-x-full');
    elements.drawerPanel?.classList.remove('translate-x-0');
  }

  elements.hamburgerMenuBtn?.addEventListener('click', openDrawer);
  elements.closeDrawerBtn?.addEventListener('click', closeDrawer);
  elements.drawerOverlay?.addEventListener('click', closeDrawer);

  // ==========================================
  // 3-SECTION NAVIGATION LOGIC
  // ==========================================
  function switchMainSection(sectionId) {
    state.currentSection = sectionId;

    // Update Top Header Indicator
    if (sectionId === 'quran') {
      if (elements.currentSectionIcon) elements.currentSectionIcon.textContent = '📖';
      if (elements.currentSectionLabel) elements.currentSectionLabel.textContent = 'المصحف الشريف';
    } else if (sectionId === 'ai-chat') {
      if (elements.currentSectionIcon) elements.currentSectionIcon.textContent = '✨';
      if (elements.currentSectionLabel) elements.currentSectionLabel.textContent = 'مساعد ميزان القرآني';
    } else if (sectionId === 'prayer') {
      if (elements.currentSectionIcon) elements.currentSectionIcon.textContent = '🕌';
      if (elements.currentSectionLabel) elements.currentSectionLabel.textContent = 'رفيق الصلاة والمواقيت';
    }

    // Update Drawer Item Highlight
    elements.mainNavItems?.forEach(item => {
      const isTarget = item.getAttribute('data-section') === sectionId;
      if (isTarget) {
        item.classList.add('bg-emerald-800/80', 'border-amber-400', 'text-amber-200');
        item.classList.remove('bg-emerald-950/40', 'border-emerald-800/50', 'text-emerald-100');
      } else {
        item.classList.remove('bg-emerald-800/80', 'border-amber-400', 'text-amber-200');
        item.classList.add('bg-emerald-950/40', 'border-emerald-800/50', 'text-emerald-100');
      }
    });

    // Toggle Sub-Navigation Bars
    const quranSubnav = document.getElementById('quran-subnav-bar');
    const prayerSubnav = document.getElementById('prayer-subnav-bar');
    if (quranSubnav) quranSubnav.classList.toggle('hidden', sectionId !== 'quran');
    if (prayerSubnav) prayerSubnav.classList.toggle('hidden', sectionId !== 'prayer');

    // Switch Visible Tab Panel
    elements.tabContents?.forEach(panel => {
      panel.classList.toggle('hidden', panel.id !== `tab-panel-${sectionId}`);
    });

    // Reset subtabs active styling
    if (sectionId === 'quran') {
      document.querySelectorAll('.quran-subtab-btn').forEach(b => {
        const isDefault = b.getAttribute('data-subtab') === 'quran';
        b.classList.toggle('bg-emerald-800', isDefault);
        b.classList.toggle('text-amber-300', isDefault);
        b.classList.toggle('bg-emerald-950/60', !isDefault);
        b.classList.toggle('text-emerald-200', !isDefault);
      });
    } else if (sectionId === 'prayer') {
      document.querySelectorAll('.prayer-subtab-btn').forEach(b => {
        const isDefault = b.getAttribute('data-subtab') === 'prayer';
        b.classList.toggle('bg-emerald-800', isDefault);
        b.classList.toggle('text-amber-300', isDefault);
        b.classList.toggle('bg-emerald-950/60', !isDefault);
        b.classList.toggle('text-emerald-200', !isDefault);
      });
      renderPrayerTimesAndQibla();
      renderPrayerTracker();
    }

    closeDrawer();
  }

  // Bind Quran Subtabs
  document.querySelectorAll('.quran-subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-subtab');
      document.querySelectorAll('.quran-subtab-btn').forEach(b => {
        b.classList.remove('bg-emerald-800', 'text-amber-300');
        b.classList.add('bg-emerald-950/60', 'text-emerald-200');
      });
      btn.classList.add('bg-emerald-800', 'text-amber-300');
      btn.classList.remove('bg-emerald-950/60', 'text-emerald-200');
      switchTab(target);
    });
  });

  // Bind Prayer Subtabs
  document.querySelectorAll('.prayer-subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-subtab');
      document.querySelectorAll('.prayer-subtab-btn').forEach(b => {
        b.classList.remove('bg-emerald-800', 'text-amber-300');
        b.classList.add('bg-emerald-950/60', 'text-emerald-200');
      });
      btn.classList.add('bg-emerald-800', 'text-amber-300');
      btn.classList.remove('bg-emerald-950/60', 'text-emerald-200');
      switchTab(target);
    });
  });

  // Bind Drawer Items Click
  elements.mainNavItems?.forEach(item => {
    item.addEventListener('click', () => {
      const section = item.getAttribute('data-section');
      switchMainSection(section);
    });
  });

  elements.headerBrandLogo?.addEventListener('click', () => {
    switchMainSection('ai-chat');
  });

  // Preserve sub-tab compatibility
  function switchTab(tabId) {
    state.currentTab = tabId;
    elements.tabContents?.forEach(content => {
      content.classList.toggle('hidden', content.id !== `tab-panel-${tabId}`);
    });

    if (tabId === 'hifdh') renderQuizSurahDirectory();
    if (tabId === 'khatmah') updateKhatmahUI();
    if (tabId === 'athkar') renderAthkar();
    if (tabId === 'semantic-search') renderAllSemanticTopics();
    if (tabId === 'prayer') {
      renderPrayerTimesAndQibla();
      renderPrayerTracker();
    }
  }


  // ==========================================
  // SURAH DIRECTORY & SEARCH
  // ==========================================
  function renderSurahDirectory(surahs = QURAN_DATA.surahs) {
    if (!elements.surahListContainer) return;
    elements.surahListContainer.innerHTML = '';

    surahs.forEach(surah => {
      const item = document.createElement('button');
      item.className = `w-full text-right p-3 rounded-xl transition flex items-center justify-between border ${
        state.currentSurahNumber === surah.number
          ? 'bg-emerald-800/80 border-amber-400 shadow-md text-amber-200'
          : 'bg-emerald-950/40 hover:bg-emerald-900/40 border-emerald-800/40 text-emerald-100'
      }`;

      item.innerHTML = `
        <div class="flex items-center gap-3">
          <span class="ayah-badge font-mono">${surah.number}</span>
          <div>
            <h4 class="font-bold text-base font-ui">${surah.name}</h4>
            <span class="text-xs text-emerald-400/80">${surah.englishName} • ${surah.englishNameTranslation}</span>
          </div>
        </div>
        <div class="text-left text-xs text-emerald-300/70">
          <div>${surah.revelationType === 'Meccan' ? 'مكية 🕋' : 'مدنية 🕌'}</div>
          <div>${surah.numberOfAyahs} آية</div>
        </div>
      `;

      item.addEventListener('click', () => {
        audioPlayer.play(surah.number, 1, surah.numberOfAyahs);
        loadSurah(surah.number, true);
      });

      elements.surahListContainer.appendChild(item);
    });
  }

  elements.surahSearchInput?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    const filtered = QURAN_DATA.surahs.filter(s =>
      s.name.includes(q) ||
      s.englishName.toLowerCase().includes(q) ||
      String(s.number) === q
    );
    renderSurahDirectory(filtered);
  });

  // ==========================================
  // QURAN READER & RENDERING
  // ==========================================
  async function loadSurah(surahNumber, keepActivePlayback = false) {
    state.currentSurahNumber = surahNumber;
    renderSurahDirectory(); // Update active highlights in list
    if (!keepActivePlayback) {
      audioPlayer.prepareSurah(surahNumber);
      updateAudioInfo(surahNumber, 1);
    }

    elements.quranContentArea.innerHTML = `
      <div class="text-center py-16 text-emerald-300 animate-pulse">
        <div class="text-4xl mb-4">📖</div>
        <p class="text-lg">جاري تحميل آيات سورة ${QURAN_DATA.surahs[surahNumber - 1]?.name}...</p>
      </div>
    `;

    try {
      const surahData = await QURAN_DATA.getSurah(surahNumber);
      state.currentSurahData = surahData;
      renderSurahView(surahData);
      if (!keepActivePlayback) {
        audioPlayer.prepareSurah(surahNumber, surahData.ayahs.length);
        updateAudioInfo(surahNumber, 1);
      } else {
        audioPlayer.totalAyahs = surahData.ayahs.length;
        const activeVerse = document.getElementById(`verse-${surahNumber}-${audioPlayer.currentAyah}`);
        if (activeVerse) activeVerse.classList.add('verse-active');
      }
    } catch (err) {
      elements.quranContentArea.innerHTML = `
        <div class="text-center py-12 text-red-300">
          <p>تعذر تحميل السورة. يرجى التحقق من اتصالك بالإنترنت.</p>
        </div>
      `;
    }
  }

  function renderSurahView(surah) {
    const meta = QURAN_DATA.surahs.find(s => s.number === surah.number);
    elements.currentSurahTitle.textContent = surah.name;
    elements.surahInfoBadge.textContent = `${meta?.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} • ${meta?.numberOfAyahs || surah.ayahs.length} آية • الجزء ${meta?.juz || 1}`;

    const isFatiha = surah.number === 1;
    const isTawba = surah.number === 9;

    let html = `
      <div class="surah-header-frame mb-8">
        <h2 class="text-2xl md:text-3xl font-bold text-amber-300 font-ui">${surah.name}</h2>
        <div class="text-emerald-300/80 text-sm mt-1">ترتيب النزول: ${meta?.revelationOrder || '-'} • عدد الآيات: ${meta?.numberOfAyahs || surah.ayahs.length}</div>
        ${!isTawba && !isFatiha ? `<div class="basmalah-text mt-4">بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ</div>` : ''}
      </div>
    `;

    if (state.readingMode === 'mushaf') {
      // Continuous Mushaf Reading View
      html += `<div class="font-quran text-right leading-loose p-4 md:p-6 rounded-2xl bg-emerald-950/20 border border-emerald-900/40 text-emerald-50" style="font-size: ${state.fontSize}px;">`;
      surah.ayahs.forEach(ayah => {
        let verseText = ayah.text;
        if (state.hifdhMaskActive) {
          verseText = MizaHifdhAssistant.maskAyahText(ayah.text);
        }
        html += `
          <span class="inline ayah-span cursor-pointer transition hover:text-amber-200" id="verse-${surah.number}-${ayah.numberInSurah}" data-surah="${surah.number}" data-ayah="${ayah.numberInSurah}">
            ${verseText}
            <span class="ayah-symbol" title="آية ${ayah.numberInSurah}">۝<span class="text-xs font-mono">${ayah.numberInSurah}</span></span>
          </span>
        `;
      });
      html += `</div>`;
    } else {
      // Study View (Verse-by-Verse with Audio & Tafsir & Translation)
      html += `<div class="space-y-6">`;
      surah.ayahs.forEach(ayah => {
        let verseText = ayah.text;
        if (state.hifdhMaskActive) {
          verseText = MizaHifdhAssistant.maskAyahText(ayah.text);
        }
        html += `
          <div class="verse-card p-5 md:p-6 rounded-2xl bg-emerald-950/40 border border-emerald-800/40 transition hover:border-amber-400/50" id="verse-${surah.number}-${ayah.numberInSurah}">
            <div class="flex items-center justify-between pb-3 mb-3 border-b border-emerald-900/50 text-xs text-emerald-400">
              <div class="flex items-center gap-2">
                <span class="ayah-badge font-mono">${ayah.numberInSurah}</span>
                <span class="text-emerald-300 font-semibold">${surah.name} : ${ayah.numberInSurah}</span>
              </div>
              <div class="flex items-center gap-2">
                <button class="ayah-play-btn px-2.5 py-1 rounded-lg bg-emerald-800/60 hover:bg-emerald-700/80 text-amber-300 text-xs flex items-center gap-1 transition cursor-pointer" data-surah="${surah.number}" data-ayah="${ayah.numberInSurah}">
                  <span>▶ استماع</span>
                </button>
                <button class="ayah-card-btn px-2.5 py-1 rounded-lg bg-emerald-800/60 hover:bg-emerald-700/80 text-amber-300 text-xs flex items-center gap-1 transition cursor-pointer" data-text="${ayah.text}" data-surah="${surah.name}" data-ayah="${ayah.numberInSurah}" data-trans="${ayah.translation || ''}" title="تصميم ومشاركة كصورة فنية">
                  <span>🎨 كبطاقة</span>
                </button>
                <button class="ayah-ai-btn px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs flex items-center gap-1 transition cursor-pointer" data-surah="${surah.number}" data-ayah="${ayah.numberInSurah}" data-text="${ayah.text}">
                  <span>✨ تدبر بـ AI</span>
                </button>
                <button class="ayah-bookmark-btn p-1.5 rounded-lg hover:bg-emerald-800/60 text-emerald-400 transition cursor-pointer" title="حفظ علامة مرجعية" data-surah="${surah.number}" data-surahname="${surah.name}" data-ayah="${ayah.numberInSurah}" data-text="${ayah.text}">
                  🔖
                </button>
              </div>
            </div>

            <!-- Verse Arabic Text -->
            <p class="font-quran text-right text-emerald-50 my-3 leading-relaxed" style="font-size: ${state.fontSize}px;">
              ${verseText}
            </p>

            <!-- English Translation -->
            ${ayah.translation ? `
              <div class="mt-3 pt-3 border-t border-emerald-900/30 text-emerald-200/80 text-sm font-sans text-left dir-ltr">
                <span class="text-xs text-amber-400 font-bold block mb-1">TRANSLATION</span>
                ${ayah.translation}
              </div>
            ` : ''}

            <!-- Tafsir Drawer -->
            ${ayah.tafsir ? `
              <div class="mt-3 pt-3 border-t border-emerald-900/30 text-emerald-300/90 text-sm">
                <span class="text-xs text-amber-400 font-bold block mb-1">💡 التفسير الميسر:</span>
                <p class="leading-relaxed font-ui">${ayah.tafsir}</p>
              </div>
            ` : ''}
          </div>
        `;
      });
      html += `</div>`;
    }

    elements.quranContentArea.innerHTML = html;
    bindAyahEvents();
  }

  function bindAyahEvents() {
    // Play Ayah
    document.querySelectorAll('.ayah-play-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const s = parseInt(btn.getAttribute('data-surah'));
        const a = parseInt(btn.getAttribute('data-ayah'));
        audioPlayer.play(s, a, state.currentSurahData.ayahs.length);
      });
    });

    // Ask AI about this Ayah
    document.querySelectorAll('.ayah-ai-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = btn.getAttribute('data-surah');
        const a = btn.getAttribute('data-ayah');
        const text = btn.getAttribute('data-text');
        switchTab('ai-chat');
        sendUserAIMessage(`ما هي اللطائف التفسيرية والهدايات العملية في قوله تعالى: "${text}" [سورة ${state.currentSurahData.name}، آية ${a}]؟`);
      });
    });

    // Card Studio for Ayah
    document.querySelectorAll('.ayah-card-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const text = btn.getAttribute('data-text');
        const sName = btn.getAttribute('data-surah');
        const a = btn.getAttribute('data-ayah');
        const trans = btn.getAttribute('data-trans');
        cardStudio.openStudio(text, sName, a, trans);
      });
    });

    // Bookmark Ayah
    document.querySelectorAll('.ayah-bookmark-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = parseInt(btn.getAttribute('data-surah'));
        const sName = btn.getAttribute('data-surahname');
        const a = parseInt(btn.getAttribute('data-ayah'));
        const text = btn.getAttribute('data-text');
        khatmahPlanner.addBookmark(s, sName, a, text);
        btn.textContent = '✅';
        setTimeout(() => { btn.textContent = '🔖'; }, 1500);
      });
    });

    // Click on Ayah in mushaf mode
    document.querySelectorAll('.ayah-span').forEach(span => {
      span.addEventListener('click', () => {
        const s = parseInt(span.getAttribute('data-surah'));
        const a = parseInt(span.getAttribute('data-ayah'));
        audioPlayer.play(s, a, state.currentSurahData.ayahs.length);
      });
    });
  }

  // Toggle Reading Mode (Mushaf vs Study)
  elements.readingModeToggleBtn?.addEventListener('click', () => {
    state.readingMode = state.readingMode === 'study' ? 'mushaf' : 'study';
    elements.readingModeToggleBtn.textContent = state.readingMode === 'study' ? '📖 وضع المصحف' : '📑 وضع التفسير';
    if (state.currentSurahData) {
      renderSurahView(state.currentSurahData);
    }
  });

  // ==========================================
  // AUDIO SYNCHRONIZATION & HIGHLIGHTING
  // ==========================================
  function updateAudioInfo(surahNum, ayahNum) {
    const surahMeta = QURAN_DATA.surahs.find(s => s.number === surahNum);
    elements.audioSurahTitle.textContent = surahMeta ? surahMeta.name : `سورة ${surahNum}`;
    elements.audioAyahNumber.textContent = `الآية: ${ayahNum}`;
  }

  audioPlayer.onAyahChange((surahNum, ayahNum) => {
    updateAudioInfo(surahNum, ayahNum);
    khatmahPlanner.setLastPosition(surahNum, ayahNum);

    // Remove previous highlights
    document.querySelectorAll('.verse-active').forEach(el => el.classList.remove('verse-active'));

    // Highlight current active verse card
    const targetVerse = document.getElementById(`verse-${surahNum}-${ayahNum}`);
    if (targetVerse) {
      targetVerse.classList.add('verse-active');
      targetVerse.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });

  audioPlayer.onStateChange((audioState) => {
    if (audioState === 'playing') {
      elements.audioPlayBtn.innerHTML = '⏸';
      elements.audioWaveVisual.classList.remove('hidden');
    } else {
      elements.audioPlayBtn.innerHTML = '▶';
      elements.audioWaveVisual.classList.add('hidden');
    }
  });

  elements.audioPlayBtn?.addEventListener('click', () => {
    audioPlayer.togglePlay();
  });

  elements.audioNextBtn?.addEventListener('click', () => {
    audioPlayer.nextAyah();
  });

  elements.audioPrevBtn?.addEventListener('click', () => {
    audioPlayer.prevAyah();
  });

  elements.audioReciterSelect?.addEventListener('change', (e) => {
    audioPlayer.setReciter(e.target.value);
  });

  elements.audioSpeedSelect?.addEventListener('change', (e) => {
    audioPlayer.setPlaybackRate(parseFloat(e.target.value));
  });

  // Audio Player Collapse / Expand
  elements.audioToggleCollapseBtn?.addEventListener('click', () => {
    elements.audioPlayerBar.classList.add('translate-y-full');
    elements.audioMiniPill?.classList.remove('hidden');
  });

  elements.audioExpandPillBtn?.addEventListener('click', () => {
    elements.audioPlayerBar.classList.remove('translate-y-full');
    elements.audioMiniPill?.classList.add('hidden');
  });

  // Populate reciters dropdown
  if (elements.audioReciterSelect) {
    elements.audioReciterSelect.innerHTML = QURAN_DATA.reciters.map(r => `
      <option value="${r.id}">${r.photo} ${r.name}</option>
    `).join('');
  }

  // ==========================================
  // MIZAN AI CHATBOT ENGINE
  // ==========================================
  let isAiResponding = false;

  async function sendUserAIMessage(text) {
    if (!text || text.trim() === '' || isAiResponding) return;
    const cleanText = text.trim();
    isAiResponding = true;
    if (elements.aiChatSendBtn) elements.aiChatSendBtn.disabled = true;
    if (elements.aiChatInput) elements.aiChatInput.disabled = true;

    // Append User Message to UI
    appendChatMessage('user', cleanText);
    elements.aiChatInput.value = '';

    // Searching indicator per Requirement 2
    const typingId = appendChatMessage('ai', 'جاري البحث والتحقق في المصادر القرآنية والحديثية المعتمدة... 🔍');

    // Query Assistant
    try {
      const response = await aiAssistant.ask(cleanText, {
        surah: state.currentSurahData
      });
      replaceChatMessage(typingId, response);
    } catch (err) {
      const retryHtml = `عذراً، حدث خطأ أثناء معالجة السؤال. يرجى التحقق من الاتصال والمحاولة مجدداً.\n\n<button type="button" class="retry-ai-msg-btn px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 text-xs font-bold transition flex items-center gap-1 cursor-pointer" data-prompt="${encodeURIComponent(cleanText)}"><span>🔄 إعادة إرسال السؤال</span></button>`;
      replaceChatMessage(typingId, retryHtml);
    } finally {
      isAiResponding = false;
      if (elements.aiChatSendBtn) elements.aiChatSendBtn.disabled = false;
      if (elements.aiChatInput) {
        elements.aiChatInput.disabled = false;
        elements.aiChatInput.focus();
      }
    }
  }

  function appendChatMessage(role, text) {
    const id = 'msg-' + Date.now() + Math.random().toString(36).substr(2, 4);
    const msgDiv = document.createElement('div');
    msgDiv.id = id;
    msgDiv.className = `flex ${role === 'user' ? 'justify-start' : 'justify-end'} mb-4`;

    const isUser = role === 'user';
    msgDiv.innerHTML = `
      <div class="max-w-[85%] md:max-w-[75%] p-4 rounded-2xl ${
        isUser
          ? 'bg-emerald-800/80 text-emerald-50 rounded-br-none border border-emerald-700/50'
          : 'bg-emerald-950/90 text-emerald-100 rounded-bl-none border border-amber-500/40 shadow-lg'
      }">
        <div class="flex items-center gap-2 mb-2 text-xs ${isUser ? 'text-emerald-300' : 'text-amber-300'} font-bold">
          <span>${isUser ? '👤 أنت' : '✨ Mizan Quran AI — ميزان'}</span>
        </div>
        <div class="leading-relaxed text-sm whitespace-pre-line font-ui">${formatMarkdownText(text)}</div>
      </div>
    `;

    elements.aiChatMessages?.appendChild(msgDiv);
    if (elements.aiChatMessages) elements.aiChatMessages.scrollTop = elements.aiChatMessages.scrollHeight;
    return id;
  }

  function replaceChatMessage(id, newText) {
    const el = document.getElementById(id);
    if (el) {
      const textContainer = el.querySelector('.whitespace-pre-line');
      if (textContainer) {
        textContainer.innerHTML = formatMarkdownText(newText);
      }
      if (elements.aiChatMessages) elements.aiChatMessages.scrollTop = elements.aiChatMessages.scrollHeight;
    }
  }

  function formatMarkdownText(raw) {
    // Markdown formatters with clickable source links
    return raw
      .replace(/\[(.*?)\]\((https?:\/\/.*?)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-amber-300 underline hover:text-amber-200 transition font-bold">$1 ↗</a>')
      .replace(/\*\*(.*?)\*\*/g, '<strong class="text-amber-200 font-bold">$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/### (.*?)\n/g, '<h4 class="text-amber-300 font-bold text-base mt-2 mb-1">$1</h4>')
      .replace(/## (.*?)\n/g, '<h3 class="text-amber-300 font-bold text-lg mt-3 mb-1">$1</h3>');
  }

  elements.aiChatSendBtn?.addEventListener('click', () => {
    sendUserAIMessage(elements.aiChatInput.value);
  });

  elements.aiChatInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendUserAIMessage(elements.aiChatInput.value);
    }
  });

  elements.aiPromptChips.forEach(chip => {
    chip.addEventListener('click', () => {
      sendUserAIMessage(chip.getAttribute('data-prompt'));
    });
  });

  // Delegated retry button click handler for AI chat error messages
  elements.aiChatMessages?.addEventListener('click', (e) => {
    const retryBtn = e.target.closest('.retry-ai-msg-btn');
    if (retryBtn) {
      const prompt = decodeURIComponent(retryBtn.getAttribute('data-prompt') || '');
      if (prompt) sendUserAIMessage(prompt);
    }
  });

  // ==========================================
  // SEMANTIC & EMOTION SEARCH
  // ==========================================
  function renderAllSemanticTopics() {
    renderSemanticResults(MizaSemanticSearch.getAllTopics());
  }

  function renderSemanticResults(topics) {
    if (!elements.semanticResultsContainer) return;
    elements.semanticResultsContainer.innerHTML = '';

    if (topics.length === 0) {
      elements.semanticResultsContainer.innerHTML = `
        <div class="col-span-full text-center py-12 text-emerald-400">
          <p class="text-lg">لم يتم العثور على نتائج مطابقة لهذا الشعور أو الموضوع.</p>
          <span class="text-xs text-emerald-500 mt-2 block">جرب كلمات أخرى مثل: حزن، خوف، رزق، توبة، والدين.</span>
        </div>
      `;
      return;
    }

    topics.forEach(topic => {
      const card = document.createElement('div');
      card.className = "p-5 rounded-2xl bg-emerald-950/40 border border-emerald-800/40 hover:border-amber-400/50 transition";
      
      let versesHtml = topic.verses.map(v => `
        <div class="my-4 p-4 rounded-xl bg-emerald-900/30 border border-emerald-800/30">
          <div class="flex items-center justify-between text-xs text-amber-300 font-bold mb-2">
            <span>سورة ${v.surahName} (الآية ${v.ayahNumber})</span>
            <button class="px-2 py-0.5 rounded bg-emerald-800/70 text-emerald-100 hover:text-amber-300 text-xs transition" onclick="window.playSpecificAyah(${v.surahNumber}, ${v.ayahNumber})">
              ▶ استماع
            </button>
          </div>
          <p class="font-quran text-right text-emerald-50 text-xl leading-relaxed my-2">﴿ ${v.text} ﴾</p>
          <p class="text-xs text-emerald-300/90 font-ui mt-2"><strong class="text-amber-400">💡 هداية وتدبر:</strong> ${v.reflection}</p>
        </div>
      `).join('');

      card.innerHTML = `
        <div class="flex items-center gap-3 mb-3 border-b border-emerald-900/40 pb-3">
          <span class="text-3xl">${topic.icon}</span>
          <div>
            <h3 class="font-bold text-lg text-amber-300">${topic.title}</h3>
            <span class="text-xs text-emerald-400/70">${topic.titleEn}</span>
          </div>
        </div>
        <div>${versesHtml}</div>
      `;

      elements.semanticResultsContainer.appendChild(card);
    });
  }

  window.playSpecificAyah = (sNum, aNum) => {
    const meta = QURAN_DATA.surahs.find(s => s.number === Number(sNum));
    audioPlayer.play(sNum, aNum, meta ? meta.numberOfAyahs : null);
  };

  elements.semanticSearchBtn?.addEventListener('click', () => {
    const q = elements.semanticSearchInput.value.trim();
    if (q) {
      const results = MizaSemanticSearch.search(q);
      renderSemanticResults(results);
    } else {
      renderAllSemanticTopics();
    }
  });

  elements.emotionQuickPills.forEach(pill => {
    pill.addEventListener('click', () => {
      const q = pill.getAttribute('data-keyword');
      elements.semanticSearchInput.value = q;
      const results = MizaSemanticSearch.search(q);
      renderSemanticResults(results);
    });
  });

  // ==========================================
  // SURAH-BASED QURAN QUIZ ENGINE
  // ==========================================
  let currentQuizSurah = null;
  let currentQuizMode = 'quick'; // 'quick' (5 questions) or 'comp' (scaled to surah length)

  function renderQuizSurahDirectory(surahs = QURAN_DATA.surahs) {
    if (!elements.quizSurahsGrid) return;
    elements.quizSurahsGrid.innerHTML = '';

    surahs.forEach(surah => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = "p-3 rounded-2xl bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-800/60 hover:border-amber-400/60 transition text-right group cursor-pointer flex flex-col justify-between";
      card.innerHTML = `
        <div class="flex items-center justify-between w-full mb-2">
          <span class="w-6 h-6 rounded-lg bg-emerald-900/80 group-hover:bg-amber-500/20 text-emerald-300 group-hover:text-amber-300 font-mono text-xs flex items-center justify-center font-bold border border-emerald-700/50">${surah.number}</span>
          <span class="text-[10px] text-emerald-400/80 bg-emerald-900/40 px-1.5 py-0.5 rounded">${surah.revelationType === 'Meccan' ? 'مكية 🕋' : 'مدنية 🕌'}</span>
        </div>
        <div class="font-bold text-amber-200 text-sm group-hover:text-amber-300 font-ui mb-1">${surah.name}</div>
        <div class="text-[11px] text-emerald-400/70 font-mono flex items-center justify-between w-full">
          <span>${surah.englishName}</span>
          <span class="text-amber-400/90 font-bold">${surah.numberOfAyahs} آية</span>
        </div>
      `;

      card.addEventListener('click', () => {
        startSurahQuizFlow(surah.number, currentQuizMode);
      });

      elements.quizSurahsGrid.appendChild(card);
    });
  }

  async function startSurahQuizFlow(surahNumber, mode = 'quick') {
    currentQuizMode = mode;
    const meta = QURAN_DATA.surahs.find(s => s.number === surahNumber);
    if (!meta) return;
    currentQuizSurah = meta;

    if (elements.quizActiveSurahTitle) elements.quizActiveSurahTitle.textContent = meta.name;
    if (elements.quizActiveSurahBadge) {
      elements.quizActiveSurahBadge.textContent = `${meta.numberOfAyahs} آية • ${meta.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} • الجزء ${meta.juz || 1}`;
    }

    // Toggle mode buttons active state
    if (elements.quizModeQuickBtn) {
      elements.quizModeQuickBtn.className = `px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
        mode === 'quick' ? 'bg-emerald-800 text-amber-300 shadow' : 'text-emerald-300 hover:text-amber-200'
      }`;
    }
    if (elements.quizModeCompBtn) {
      elements.quizModeCompBtn.className = `px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
        mode === 'comp' ? 'bg-emerald-800 text-amber-300 shadow' : 'text-emerald-300 hover:text-amber-200'
      }`;
    }

    // Switch view to Active screen
    elements.surahQuizSelectionScreen?.classList.add('hidden');
    elements.surahQuizResultsScreen?.classList.add('hidden');
    elements.surahQuizActiveScreen?.classList.remove('hidden');

    if (elements.quizQuestionsList) {
      elements.quizQuestionsList.innerHTML = `
        <div class="text-center py-12 text-emerald-300 animate-pulse font-ui">
          <div class="text-3xl mb-3">📖</div>
          <p>جاري تحضير أسئلة سورة ${meta.name} وتنسيق خيارات الإجابة...</p>
        </div>
      `;
    }

    try {
      const session = await surahQuiz.startQuiz(surahNumber, mode);
      renderQuizQuestions(session.questions);
      updateQuizProgress();
    } catch (err) {
      if (elements.quizQuestionsList) {
        elements.quizQuestionsList.innerHTML = `
          <div class="p-6 rounded-2xl bg-red-950/60 border border-red-800 text-red-200 text-center font-ui">
            <p>تعذر تجهيز أسئلة السورة حاليًا. يرجى المحاولة مرة أخرى.</p>
          </div>
        `;
      }
    }
  }

  function renderQuizQuestions(questions) {
    if (!elements.quizQuestionsList) return;
    elements.quizQuestionsList.innerHTML = '';
    elements.quizUnansweredWarning?.classList.add('hidden');

    questions.forEach((q, qIndex) => {
      const qCard = document.createElement('div');
      qCard.className = "p-5 sm:p-6 rounded-2xl bg-emerald-950/60 border border-emerald-800/60 shadow-md";
      qCard.id = `quiz-q-card-${qIndex}`;

      let quoteHtml = '';
      if (q.quoteText) {
        quoteHtml = `
          <div class="my-3 p-3.5 rounded-xl bg-emerald-900/40 border border-emerald-800/40 text-right">
            <p class="font-quran text-lg md:text-xl text-amber-100 leading-relaxed">${q.quoteText}</p>
            ${q.surahPosition ? `<span class="text-[11px] text-emerald-400 block mt-1">${q.surahPosition}</span>` : ''}
          </div>
        `;
      }

      let optionsHtml = q.options.map((optText, optIndex) => `
        <button type="button" class="quiz-option-btn w-full p-3.5 sm:p-4 rounded-xl text-right font-ui text-sm sm:text-base border transition flex items-center justify-between cursor-pointer border-emerald-800/40 bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-100" data-qindex="${qIndex}" data-optindex="${optIndex}">
          <span class="option-text leading-relaxed">${optText}</span>
          <span class="option-radio-indicator w-5 h-5 rounded-full border-2 border-emerald-600 flex items-center justify-center shrink-0 mr-3"></span>
        </button>
      `).join('');

      qCard.innerHTML = `
        <div class="flex items-center justify-between pb-3 mb-3 border-b border-emerald-900/60 text-xs">
          <div class="flex items-center gap-2">
            <span class="w-6 h-6 rounded-full bg-amber-500/20 text-amber-300 flex items-center justify-center font-bold font-mono">${qIndex + 1}</span>
            <span class="text-amber-300/90 font-bold">${q.typeLabel || 'سؤال قرآني'}</span>
          </div>
          <span class="text-emerald-400/80 text-[11px]">السؤال ${qIndex + 1} من ${questions.length}</span>
        </div>
        <h4 class="font-bold text-base sm:text-lg text-emerald-50 font-ui mb-2">${q.prompt}</h4>
        ${quoteHtml}
        <div class="space-y-2.5 mt-4" id="quiz-options-group-${qIndex}">
          ${optionsHtml}
        </div>
      `;

      elements.quizQuestionsList.appendChild(qCard);
    });

    // Option selection binding - CRITICAL: Record only, NO evaluation or green/red!
    elements.quizQuestionsList.querySelectorAll('.quiz-option-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const qIndex = parseInt(btn.getAttribute('data-qindex'));
        const optIndex = parseInt(btn.getAttribute('data-optindex'));

        // Record selection in surahQuiz
        surahQuiz.selectAnswer(qIndex, optIndex);

        // Visually mark selected option in DOM
        const optionsGroup = document.getElementById(`quiz-options-group-${qIndex}`);
        if (optionsGroup) {
          optionsGroup.querySelectorAll('.quiz-option-btn').forEach((b, idx) => {
            const isSelected = idx === optIndex;
            const indicator = b.querySelector('.option-radio-indicator');
            if (isSelected) {
              b.className = "quiz-option-btn w-full p-3.5 sm:p-4 rounded-xl text-right font-ui text-sm sm:text-base border transition flex items-center justify-between cursor-pointer border-amber-400 bg-amber-400/20 text-amber-200 font-bold shadow-sm";
              if (indicator) {
                indicator.className = "option-radio-indicator w-5 h-5 rounded-full border-2 border-amber-400 bg-amber-400 flex items-center justify-center shrink-0 mr-3 text-emerald-950 text-xs font-black";
                indicator.innerHTML = "✓";
              }
            } else {
              b.className = "quiz-option-btn w-full p-3.5 sm:p-4 rounded-xl text-right font-ui text-sm sm:text-base border transition flex items-center justify-between cursor-pointer border-emerald-800/40 bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-100";
              if (indicator) {
                indicator.className = "option-radio-indicator w-5 h-5 rounded-full border-2 border-emerald-600 flex items-center justify-center shrink-0 mr-3";
                indicator.innerHTML = "";
              }
            }
          });
        }

        updateQuizProgress();
      });
    });
  }

  function updateQuizProgress() {
    const answered = surahQuiz.getAnsweredCount();
    const total = surahQuiz.questions.length;
    const pct = total > 0 ? Math.round((answered / total) * 100) : 0;

    if (elements.quizProgressText) {
      elements.quizProgressText.textContent = `أجبت عن ${answered} من ${total} أسئلة`;
    }
    if (elements.quizProgressPct) {
      elements.quizProgressPct.textContent = `${pct}%`;
    }
    if (elements.quizProgressBarFill) {
      elements.quizProgressBarFill.style.width = `${pct}%`;
    }

    if (!surahQuiz.hasUnansweredQuestions()) {
      elements.quizUnansweredWarning?.classList.add('hidden');
    }
  }

  function submitSurahQuizFlow() {
    if (surahQuiz.hasUnansweredQuestions()) {
      if (elements.quizUnansweredWarning && elements.quizUnansweredWarning.classList.contains('hidden')) {
        elements.quizUnansweredWarning.classList.remove('hidden');
        elements.quizUnansweredWarning.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }

    const results = surahQuiz.submitQuiz();

    // Hide active screen, show results screen
    elements.surahQuizActiveScreen?.classList.add('hidden');
    elements.surahQuizResultsScreen?.classList.remove('hidden');

    if (elements.quizResultsScore) {
      elements.quizResultsScore.textContent = `${results.score} / ${results.total}`;
    }
    if (elements.quizResultsPercentage) {
      elements.quizResultsPercentage.textContent = `${results.percentage}% نسبة الإتقان`;
    }
    if (elements.quizResultsEncouragement) {
      elements.quizResultsEncouragement.textContent = results.encouragement;
    }

    // Render detailed review list
    if (elements.quizReviewList) {
      elements.quizReviewList.innerHTML = '';
      results.review.forEach(item => {
        const reviewCard = document.createElement('div');
        reviewCard.className = `p-4 sm:p-5 rounded-2xl border ${
          item.isCorrect
            ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-100'
            : 'bg-red-950/40 border-red-800/60 text-red-100'
        }`;

        reviewCard.innerHTML = `
          <div class="flex items-center justify-between pb-2 mb-2 border-b ${item.isCorrect ? 'border-emerald-800/40' : 'border-red-800/40'} text-xs">
            <span class="font-bold ${item.isCorrect ? 'text-emerald-300' : 'text-red-300'}">
              ${item.isCorrect ? '✅ إجابة صحيحة' : '❌ إجابة خاطئة'}
            </span>
            <span class="text-emerald-400/80 font-mono text-[11px]">سؤال ${item.questionNumber} • ${item.typeLabel}</span>
          </div>

          <h5 class="font-bold text-sm sm:text-base font-ui text-emerald-50 mb-2">${item.prompt}</h5>
          ${item.quoteText ? `<div class="p-2.5 rounded-xl bg-emerald-900/30 font-quran text-base text-amber-200 mb-2">${item.quoteText}</div>` : ''}

          <div class="space-y-1.5 text-xs font-ui mt-3">
            <div class="flex items-start gap-1.5">
              <span class="font-bold shrink-0 ${item.isCorrect ? 'text-emerald-300' : 'text-red-300'}">إجابتك:</span>
              <span class="${item.isCorrect ? 'text-emerald-200 font-semibold' : 'text-red-200 line-through'}">${item.userSelectedText}</span>
            </div>
            ${!item.isCorrect ? `
              <div class="flex items-start gap-1.5 text-emerald-300 font-semibold">
                <span class="shrink-0 font-bold">الإجابة الصحيحة:</span>
                <span>${item.correctText}</span>
              </div>
            ` : ''}
          </div>

          ${item.explanation ? `
            <div class="mt-3 pt-2.5 border-t ${item.isCorrect ? 'border-emerald-900/40' : 'border-red-900/40'} text-xs text-emerald-300/90 font-ui leading-relaxed">
              <span class="font-bold text-amber-400">💡 التفسير والبيان:</span> ${item.explanation}
            </div>
          ` : ''}
        `;

        elements.quizReviewList.appendChild(reviewCard);
      });
    }

    elements.surahQuizResultsScreen?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Quiz Event Listeners
  elements.quizSurahSearchInput?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    const filtered = QURAN_DATA.surahs.filter(s =>
      s.name.includes(q) || s.englishName.toLowerCase().includes(q) || String(s.number) === q
    );
    renderQuizSurahDirectory(filtered);
  });

  elements.quizBackToSurahsBtn?.addEventListener('click', () => {
    elements.surahQuizActiveScreen?.classList.add('hidden');
    elements.surahQuizResultsScreen?.classList.add('hidden');
    elements.surahQuizSelectionScreen?.classList.remove('hidden');
    renderQuizSurahDirectory();
  });

  elements.quizChooseAnotherBtn?.addEventListener('click', () => {
    elements.surahQuizResultsScreen?.classList.add('hidden');
    elements.surahQuizActiveScreen?.classList.add('hidden');
    elements.surahQuizSelectionScreen?.classList.remove('hidden');
    renderQuizSurahDirectory();
  });

  elements.quizRetakeBtn?.addEventListener('click', () => {
    if (currentQuizSurah) {
      startSurahQuizFlow(currentQuizSurah.number, currentQuizMode);
    }
  });

  elements.quizModeQuickBtn?.addEventListener('click', () => {
    if (currentQuizSurah && currentQuizMode !== 'quick') {
      startSurahQuizFlow(currentQuizSurah.number, 'quick');
    }
  });

  elements.quizModeCompBtn?.addEventListener('click', () => {
    if (currentQuizSurah && currentQuizMode !== 'comp') {
      startSurahQuizFlow(currentQuizSurah.number, 'comp');
    }
  });

  elements.quizSubmitAnswersBtn?.addEventListener('click', submitSurahQuizFlow);

  // Word Masking Toggle
  elements.hifdhMaskToggleBtn?.addEventListener('click', () => {
    state.hifdhMaskActive = !state.hifdhMaskActive;
    elements.hifdhMaskToggleBtn.classList.toggle('bg-amber-500', state.hifdhMaskActive);
    elements.hifdhMaskToggleBtn.classList.toggle('text-emerald-950', state.hifdhMaskActive);
    if (state.currentSurahData) {
      renderSurahView(state.currentSurahData);
    }
  });

  // ==========================================
  // KHATMAH PLANNER & BOOKMARKS
  // ==========================================
  function updateKhatmahUI() {
    if (elements.khatmahTargetDaysSelect) {
      elements.khatmahTargetDaysSelect.value = String(khatmahPlanner.data.targetDays || 30);
    }
    const pct = khatmahPlanner.getProgressPercentage();
    elements.khatmahProgressPct.textContent = `${pct}%`;
    elements.khatmahProgressBar.style.width = `${pct}%`;
    elements.khatmahPagesCount.textContent = `${khatmahPlanner.data.completedPages} / ${khatmahPlanner.data.totalPages} صفحة`;
    elements.khatmahDailyTarget.textContent = `${khatmahPlanner.getDailyTargetPages()} صفحة`;
    elements.khatmahPerPrayer.textContent = `${khatmahPlanner.getPagesPerPrayer()} صفحات بعد كل صلاة`;

    renderBookmarks();
  }

  elements.khatmahAddPageBtn?.addEventListener('click', () => {
    khatmahPlanner.addPagesRead(1);
    updateKhatmahUI();
  });

  elements.khatmahMinusPageBtn?.addEventListener('click', () => {
    khatmahPlanner.removePagesRead(1);
    updateKhatmahUI();
  });

  elements.khatmahResetBtn?.addEventListener('click', () => {
    if (confirm('هل ترغب في إعادة ضبط عداد الختمة والبدء من جديد؟')) {
      khatmahPlanner.resetProgress();
      updateKhatmahUI();
    }
  });

  elements.khatmahTargetDaysSelect?.addEventListener('change', (e) => {
    khatmahPlanner.setTargetDays(e.target.value);
    updateKhatmahUI();
  });

  function renderBookmarks() {
    if (!elements.bookmarksListContainer) return;
    const bookmarks = khatmahPlanner.getBookmarks();
    elements.bookmarksListContainer.innerHTML = '';

    if (bookmarks.length === 0) {
      elements.bookmarksListContainer.innerHTML = `
        <div class="text-center py-6 text-emerald-400 text-sm">
          لم تقم بحفظ أي إشارات مرجعية بعد. اضغط على رمز 🔖 عند أي آية لحفظها هنا!
        </div>
      `;
      return;
    }

    bookmarks.forEach(bm => {
      const item = document.createElement('div');
      item.className = "p-3 rounded-xl bg-emerald-950/40 border border-emerald-800/40 flex items-center justify-between text-sm";
      item.innerHTML = `
        <div>
          <span class="font-bold text-amber-300">${bm.surahName} (الآية ${bm.ayahNumber})</span>
          <p class="text-xs text-emerald-300/80 font-quran mt-1">${bm.ayahText}</p>
        </div>
        <div class="flex items-center gap-2">
          <button class="px-2 py-1 rounded bg-emerald-800/70 hover:bg-emerald-700 text-emerald-100 text-xs transition" onclick="window.goToBookmark(${bm.surahNumber}, ${bm.ayahNumber})">
            الانتقال
          </button>
          <button class="text-red-400 hover:text-red-300 p-1" onclick="window.removeBookmark(${bm.id})">
            ✕
          </button>
        </div>
      `;
      elements.bookmarksListContainer.appendChild(item);
    });
  }

  window.goToBookmark = (sNum, aNum) => {
    switchTab('quran');
    loadSurah(sNum).then(() => {
      setTimeout(() => {
        const el = document.getElementById(`verse-${sNum}-${aNum}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 500);
    });
  };

  window.removeBookmark = (id) => {
    khatmahPlanner.removeBookmark(id);
    renderBookmarks();
  };

  // ==========================================
  // ATHKAR & DIGITAL TASBEEH
  // ==========================================
  function renderAthkar() {
    if (!elements.athkarListContainer) return;
    const list = ATHKAR_DATA[state.activeAthkarCategory] || ATHKAR_DATA.sabah;
    elements.athkarListContainer.innerHTML = '';

    list.forEach(item => {
      let remaining = item.count;
      const card = document.createElement('div');
      card.className = "p-5 rounded-2xl bg-emerald-950/40 border border-emerald-800/40 transition hover:border-amber-400/40 shadow-sm";
      
      card.innerHTML = `
        <div class="flex items-center justify-between pb-2 mb-3 border-b border-emerald-900/40">
          <h4 class="font-bold text-amber-300 text-sm font-ui flex items-center gap-2">
            <span>✨</span>
            <span>${item.title || 'ذكر نبوي'}</span>
          </h4>
          <span class="text-xs text-emerald-400/80 font-mono">العدد المطلوب: ${item.count}</span>
        </div>

        <p class="font-ui text-emerald-50 text-base leading-loose mb-3 text-right">${item.text}</p>
        
        <div class="flex flex-wrap items-center justify-between gap-3 text-xs pt-3 border-t border-emerald-900/30">
          <span class="text-emerald-300/80 max-w-[70%] font-ui leading-relaxed">
            <strong class="text-amber-400/90 font-bold">الفضل:</strong> ${item.reward}
          </span>
          <button class="thikr-counter-btn px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 font-bold font-mono text-sm transition active:scale-95 flex items-center gap-1.5 cursor-pointer">
            <span>المتبقي:</span>
            <span class="counter-num text-base font-black">${remaining}</span>
          </button>
        </div>
      `;

      const counterBtn = card.querySelector('.thikr-counter-btn');
      const counterNum = card.querySelector('.counter-num');

      counterBtn.addEventListener('click', () => {
        if (remaining > 1) {
          remaining--;
          counterNum.textContent = remaining;
          if (navigator.vibrate) navigator.vibrate(25);
        } else if (remaining === 1) {
          remaining = 0;
          counterBtn.className = "px-4 py-2 rounded-xl bg-emerald-600/40 border border-emerald-400 text-emerald-200 font-bold text-xs flex items-center gap-1";
          counterBtn.innerHTML = "<span>✅ اكتمل الذكر</span>";
          card.classList.add('bg-emerald-900/30', 'border-emerald-600/50');
          if (navigator.vibrate) navigator.vibrate([40, 40, 40]);
        } else {
          // Reset if clicked after completion
          remaining = item.count;
          counterNum.textContent = remaining;
          counterBtn.className = "thikr-counter-btn px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 font-bold font-mono text-sm transition active:scale-95 flex items-center gap-1.5 cursor-pointer";
          counterBtn.innerHTML = `<span>المتبقي:</span><span class="counter-num text-base font-black">${remaining}</span>`;
          card.classList.remove('bg-emerald-900/30', 'border-emerald-600/50');
        }
      });

      elements.athkarListContainer.appendChild(card);
    });
  }

  elements.athkarTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      elements.athkarTabs.forEach(t => {
        t.classList.remove('bg-emerald-800', 'text-amber-300');
        t.classList.add('text-emerald-200');
      });
      tab.classList.add('bg-emerald-800', 'text-amber-300');
      tab.classList.remove('text-emerald-200');
      state.activeAthkarCategory = tab.getAttribute('data-cat');
      renderAthkar();
    });
  });

  // Digital Tasbeeh
  elements.tasbeehClickBtn?.addEventListener('click', () => {
    state.tasbeehCount++;
    elements.tasbeehCounterDisplay.textContent = state.tasbeehCount;
    // Vibration if available on mobile
    if (navigator.vibrate) navigator.vibrate(40);
  });

  elements.tasbeehResetBtn?.addEventListener('click', () => {
    state.tasbeehCount = 0;
    elements.tasbeehCounterDisplay.textContent = 0;
  });

  // ==========================================
  // SETTINGS & MODALS
  // ==========================================
  elements.openSettingsBtn?.addEventListener('click', () => {
    elements.settingsModal?.classList.remove('hidden');
    applyThemeMode(state.themeMode, false);
    if (elements.geminiApiKeyInput) {
      elements.geminiApiKeyInput.value = localStorage.getItem('miza_gemini_api_key') || '';
    }
  });

  elements.closeSettingsBtn?.addEventListener('click', () => {
    elements.settingsModal?.classList.add('hidden');
  });

  elements.saveSettingsBtn?.addEventListener('click', () => {
    if (elements.geminiApiKeyInput) {
      localStorage.setItem('miza_gemini_api_key', elements.geminiApiKeyInput.value.trim());
      if (typeof aiAssistant !== 'undefined' && aiAssistant.retrievalEngine) {
        aiAssistant.retrievalEngine.config.geminiApiKey = elements.geminiApiKeyInput.value.trim();
      }
    }
    elements.settingsModal?.classList.add('hidden');
  });

  elements.fontSizeSlider?.addEventListener('input', (e) => {
    state.fontSize = parseInt(e.target.value);
    elements.fontSizeValue.textContent = `${state.fontSize}px`;
    document.querySelectorAll('.font-quran').forEach(el => {
      el.style.fontSize = `${state.fontSize}px`;
    });
  });

  // Card Studio Modal Events
  const cardStudioModal = document.getElementById('card-studio-modal');
  const closeCardStudioBtn = document.getElementById('close-card-studio-btn');
  closeCardStudioBtn?.addEventListener('click', () => {
    cardStudioModal?.classList.add('hidden');
  });

  document.querySelectorAll('.card-theme-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.card-theme-btn').forEach(b => {
        b.classList.remove('bg-emerald-800', 'text-amber-300', 'border-amber-400');
        b.classList.add('bg-emerald-950/80', 'text-emerald-200', 'border-emerald-800');
      });
      btn.classList.add('bg-emerald-800', 'text-amber-300', 'border-amber-400');
      btn.classList.remove('bg-emerald-950/80', 'text-emerald-200', 'border-emerald-800');
      cardStudio.setTheme(btn.getAttribute('data-theme'));
    });
  });

  const toggleTransCheckbox = document.getElementById('card-studio-toggle-trans');
  toggleTransCheckbox?.addEventListener('change', (e) => {
    cardStudio.toggleTranslation(e.target.checked);
  });

  document.getElementById('card-studio-download-btn')?.addEventListener('click', () => {
    cardStudio.downloadCard();
  });

  document.getElementById('card-studio-share-btn')?.addEventListener('click', () => {
    cardStudio.shareCard();
  });

  // Voice Recognition Events
  const voiceSurahBtn = document.getElementById('voice-surah-search-btn');
  voiceSurahBtn?.addEventListener('click', () => {
    voiceRecognition.startListening(
      elements.surahSearchInput,
      (text) => {
        const q = text.trim().toLowerCase();
        const filtered = QURAN_DATA.surahs.filter(s =>
          s.name.includes(q) || s.englishName.toLowerCase().includes(q) || String(s.number) === q
        );
        renderSurahDirectory(filtered);
      },
      (st) => {
        voiceSurahBtn.classList.toggle('mic-listening', st === 'listening');
      }
    );
  });

  const voiceAiBtn = document.getElementById('voice-ai-chat-btn');
  voiceAiBtn?.addEventListener('click', () => {
    voiceRecognition.startListening(
      elements.aiChatInput,
      (text) => {
        sendUserAIMessage(text);
      },
      (st) => {
        voiceAiBtn.classList.toggle('mic-listening', st === 'listening');
      }
    );
  });

  const voiceSemanticBtn = document.getElementById('voice-semantic-search-btn');
  voiceSemanticBtn?.addEventListener('click', () => {
    voiceRecognition.startListening(
      elements.semanticSearchInput,
      (text) => {
        const results = MizaSemanticSearch.search(text);
        renderSemanticResults(results);
      },
      (st) => {
        voiceSemanticBtn.classList.toggle('mic-listening', st === 'listening');
      }
    );
  });

  // ==========================================
  // PRAYER TIMES & 3D QIBLA COMPASS
  // ==========================================
  function applyTimingsToUI(timings) {
    const f = document.getElementById('prayer-time-fajr');
    const s = document.getElementById('prayer-time-sunrise');
    const d = document.getElementById('prayer-time-dhuhr');
    const a = document.getElementById('prayer-time-asr');
    const m = document.getElementById('prayer-time-maghrib');
    const i = document.getElementById('prayer-time-isha');
    const errBox = document.getElementById('prayer-times-error');

    if (timings) {
      if (f) f.textContent = timings.Fajr || '--:--';
      if (s) s.textContent = timings.Sunrise || '--:--';
      if (d) d.textContent = timings.Dhuhr || '--:--';
      if (a) a.textContent = timings.Asr || '--:--';
      if (m) m.textContent = timings.Maghrib || '--:--';
      if (i) i.textContent = timings.Isha || '--:--';
      if (errBox) errBox.classList.add('hidden');

      fajrAlarm.setTimezone(prayerQibla.timezone);
      const synced = fajrAlarm.syncWithFajrTime(timings.Fajr);
      if (elements.fajrAlarmTimeInput && synced) {
        elements.fajrAlarmTimeInput.value = synced;
      }
    } else {
      [f, s, d, a, m, i].forEach(el => { if (el) el.textContent = '--:--'; });
      if (errBox && prayerQibla.lastError) {
        errBox.textContent = `⚠️ ${prayerQibla.lastError}`;
        errBox.classList.remove('hidden');
      }
    }

    const needle = document.getElementById('qibla-compass-needle');
    if (needle) needle.style.transform = `rotate(${prayerQibla.qiblaBearing}deg)`;
    const degBadge = document.getElementById('qibla-degree-badge');
    if (degBadge) degBadge.textContent = `${prayerQibla.qiblaBearing}°`;

    if (state.themeMode === 'auto') {
      applyThemeMode('auto', false);
    }
  }

  prayerQibla.onTimingsUpdated((timings) => {
    applyTimingsToUI(timings);
  });

  async function renderPrayerTimesAndQibla() {
    const timings = await prayerQibla.fetchTimings();
    applyTimingsToUI(timings);
  }

  document.getElementById('detect-location-btn')?.addEventListener('click', async () => {
    const btn = document.getElementById('detect-location-btn');
    if (btn) btn.innerHTML = '<span>⏳ جاري تحديد الموقع...</span>';
    await prayerQibla.detectLocation();
    applyTimingsToUI(prayerQibla.timings);
    if (btn) btn.innerHTML = '<span>📍 تحديد موقعي الحالي تلقائياً (GPS)</span>';
  });

  document.querySelectorAll('.city-pill-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const lat = parseFloat(btn.getAttribute('data-lat'));
      const lng = parseFloat(btn.getAttribute('data-lng'));
      const cityName = btn.getAttribute('data-name') || '';
      await prayerQibla.fetchTimings(lat, lng, cityName);
      applyTimingsToUI(prayerQibla.timings);
    });
  });

  prayerQibla.initCompassListener((needleAngle) => {
    const needle = document.getElementById('qibla-compass-needle');
    if (needle) needle.style.transform = `rotate(${needleAngle}deg)`;
  });

  // ==========================================
  // PRAYER COMPANION & VOLUNTARY TRACKER
  // ==========================================
  function renderPrayerTracker() {
    const today = prayerCompanion.getTodayRecord();
    const stats = prayerCompanion.getStatistics();

    if (elements.trackerFajr) elements.trackerFajr.checked = !!today.fajr;
    if (elements.trackerDhuhr) elements.trackerDhuhr.checked = !!today.dhuhr;
    if (elements.trackerAsr) elements.trackerAsr.checked = !!today.asr;
    if (elements.trackerMaghrib) elements.trackerMaghrib.checked = !!today.maghrib;
    if (elements.trackerIsha) elements.trackerIsha.checked = !!today.isha;
    if (elements.trackerSunan) elements.trackerSunan.checked = !!today.sunan;

    if (elements.trackerStreakDays) {
      elements.trackerStreakDays.textContent = `${stats.currentStreak} ${stats.currentStreak === 1 ? 'يوم' : 'أيام'}`;
    }

    if (elements.trackerWeeklyPct) {
      elements.trackerWeeklyPct.textContent = `${stats.weeklyPercentage}%`;
    }

    if (elements.trackerWeeklySub) {
      elements.trackerWeeklySub.textContent = `${stats.weeklyCompleted} من 35 فريضة خلال آخر 7 أيام`;
    }

    if (elements.trackerWeekBadges && stats.past7Days) {
      elements.trackerWeekBadges.innerHTML = '';
      stats.past7Days.forEach(day => {
        const badge = document.createElement('div');
        badge.className = `flex flex-col items-center justify-center w-8 h-10 rounded-xl border text-[10px] font-bold ${
          day.isToday ? 'border-amber-400 bg-amber-400/20 text-amber-300' : 'border-emerald-800 bg-emerald-950/60 text-emerald-300'
        }`;
        badge.innerHTML = `
          <span>${day.dayName}</span>
          <span class="font-mono ${day.completed >= 5 ? 'text-amber-400' : 'text-emerald-400'}">${day.completed}/5</span>
        `;
        elements.trackerWeekBadges.appendChild(badge);
      });
    }
  }

  // Bind Prayer Checkbox Changes
  const trackerKeys = [
    { el: elements.trackerFajr, key: 'fajr' },
    { el: elements.trackerDhuhr, key: 'dhuhr' },
    { el: elements.trackerAsr, key: 'asr' },
    { el: elements.trackerMaghrib, key: 'maghrib' },
    { el: elements.trackerIsha, key: 'isha' },
    { el: elements.trackerSunan, key: 'sunan' }
  ];

  trackerKeys.forEach(item => {
    item.el?.addEventListener('change', () => {
      prayerCompanion.togglePrayer(item.key);
      renderPrayerTracker();
    });
  });

  // ==========================================
  // FAJR SMART ALARM SETTINGS & TRIGGERS
  // ==========================================
  if (elements.fajrAlarmTimeInput) {
    elements.fajrAlarmTimeInput.value = fajrAlarm.alarmTime;
  }

  elements.saveAlarmTimeBtn?.addEventListener('click', () => {
    const val = elements.fajrAlarmTimeInput?.value;
    if (val) {
      fajrAlarm.setAlarmTime(val, 'custom');
      alert(`تم حفظ وقت منبه الفجر على الساعة: ${val}`);
    }
  });

  // Presets
  elements.presetFajrExact?.addEventListener('click', async () => {
    const timings = prayerQibla.timings || await prayerQibla.fetchTimings();
    if (!timings?.Fajr) {
      alert('تعذر تحديد وقت الفجر الحالي. يرجى التحقق من الاتصال وإعادة المحاولة.');
      return;
    }
    fajrAlarm.setAlarmTime(timings.Fajr, 'exact');
    if (elements.fajrAlarmTimeInput) elements.fajrAlarmTimeInput.value = fajrAlarm.alarmTime;
  });

  elements.presetFajr15?.addEventListener('click', async () => {
    const timings = prayerQibla.timings || await prayerQibla.fetchTimings();
    if (!timings?.Fajr) {
      alert('تعذر تحديد وقت الفجر الحالي. يرجى التحقق من الاتصال وإعادة المحاولة.');
      return;
    }
    fajrAlarm.setAlarmTime(timings.Fajr, 'before_15');
    const synced = fajrAlarm.syncWithFajrTime(timings.Fajr);
    if (elements.fajrAlarmTimeInput) elements.fajrAlarmTimeInput.value = synced;
  });

  elements.presetFajr30?.addEventListener('click', async () => {
    const timings = prayerQibla.timings || await prayerQibla.fetchTimings();
    if (!timings?.Fajr) {
      alert('تعذر تحديد وقت الفجر الحالي. يرجى التحقق من الاتصال وإعادة المحاولة.');
      return;
    }
    fajrAlarm.setAlarmTime(timings.Fajr, 'before_30');
    const synced = fajrAlarm.syncWithFajrTime(timings.Fajr);
    if (elements.fajrAlarmTimeInput) elements.fajrAlarmTimeInput.value = synced;
  });

  // Alarm Audio Select
  elements.alarmSoundSelect?.addEventListener('change', (e) => {
    const val = e.target.value;
    if (val === 'custom') {
      elements.customAudioBox?.classList.remove('hidden');
    } else {
      elements.customAudioBox?.classList.add('hidden');
    }
    fajrAlarm.setAlarmMode(val);
  });

  // Alarm Audio Preview Button (Test Sound)
  elements.previewAlarmAudioBtn?.addEventListener('click', async () => {
    const result = await fajrAlarm.togglePreview();

    if (result.isPlaying) {
      if (elements.previewAlarmAudioIcon) elements.previewAlarmAudioIcon.textContent = '⏸';
      if (elements.previewAlarmAudioText) elements.previewAlarmAudioText.textContent = 'إيقاف المعاينة';
    } else {
      if (elements.previewAlarmAudioIcon) elements.previewAlarmAudioIcon.textContent = '▶';
      if (elements.previewAlarmAudioText) elements.previewAlarmAudioText.textContent = 'استماع وتجربة النغمة (اختبار الصوت)';
    }

    if (elements.alarmAudioStatus) {
      const msg = result.error || result.message || '';
      elements.alarmAudioStatus.textContent = msg;
      elements.alarmAudioStatus.className = `text-[11px] ${
        result.error ? 'text-red-300 border-red-700/60 bg-red-950/60' : 'text-emerald-300 border-emerald-700/60 bg-emerald-950/60'
      } p-2 rounded-xl border text-center font-ui`;
      elements.alarmAudioStatus.classList.toggle('hidden', !msg);
    }
  });

  elements.triggerCustomAudioUploadBtn?.addEventListener('click', () => {
    elements.customAlarmAudioInput?.click();
  });

  elements.customAlarmAudioInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        await fajrAlarm.setCustomAudio(file);
        if (elements.customAudioFilename) {
          elements.customAudioFilename.textContent = `الملف المختار: ${file.name}`;
          elements.customAudioFilename.classList.remove('hidden');
        }
        alert('تم تحميل وحفظ الملف الصوتي للمنبه بنجاح!');
      } catch (err) {
        alert('تعذر قراءة الملف الصوتي.');
      }
    }
  });

  // Test Alarm Button
  elements.testFajrAlarmBtn?.addEventListener('click', () => {
    fajrAlarm.triggerAlarm();
  });

  // Alarm Trigger Callback -> Show Awakening Screen
  fajrAlarm.onAlarmTrigger(() => {
    elements.fajrChallengeModal?.classList.remove('hidden');
  });

  // ==========================================
  // CHALLENGE 1: 5-QUESTION VIDEO QUIZ
  // ==========================================
  let isVideoPlaying = false;

  function resetVideoPlayerState() {
    isVideoPlaying = false;
    if (elements.videoChallengePlayer) {
      elements.videoChallengePlayer.pause();
      elements.videoChallengePlayer.src = "";
      elements.videoChallengePlayer.classList.add('hidden');
    }
    if (elements.videoChallengeIframe) {
      elements.videoChallengeIframe.src = "";
      elements.videoChallengeIframe.classList.add('hidden');
    }
    if (elements.videoLoadingIndicator) elements.videoLoadingIndicator.classList.add('hidden');
    if (elements.videoErrorOverlay) elements.videoErrorOverlay.classList.add('hidden');
    if (elements.videoPlayBtnOverlay) elements.videoPlayBtnOverlay.classList.remove('hidden');
  }

  function handleVideoPlayTrigger() {
    if (!state.currentVideoLesson) return;

    // Hide Play Overlay & Show Loading Spinner
    if (elements.videoPlayBtnOverlay) elements.videoPlayBtnOverlay.classList.add('hidden');
    if (elements.videoLoadingIndicator) elements.videoLoadingIndicator.classList.remove('hidden');
    if (elements.videoErrorOverlay) elements.videoErrorOverlay.classList.add('hidden');

    const video = state.currentVideoLesson;

    // Check if direct playable HTML5 video is available
    if (video.directUrl && elements.videoChallengePlayer) {
      elements.videoChallengePlayer.classList.remove('hidden');
      if (elements.videoChallengeIframe) elements.videoChallengeIframe.classList.add('hidden');
      elements.videoChallengePlayer.src = video.directUrl;
      
      const playPromise = elements.videoChallengePlayer.play();
      if (playPromise !== undefined) {
        playPromise.then(() => {
          isVideoPlaying = true;
          if (elements.videoLoadingIndicator) elements.videoLoadingIndicator.classList.add('hidden');
          // REQUIREMENT 5: Pause background alarm audio smoothly once video starts playing
          fajrAlarm.onVideoPlaybackStarted();
        }).catch(err => {
          console.warn("HTML5 video play promise prevented:", err);
          if (elements.videoLoadingIndicator) elements.videoLoadingIndicator.classList.add('hidden');
          if (elements.videoErrorOverlay) elements.videoErrorOverlay.classList.remove('hidden');
        });
      }
    } else if (elements.videoChallengeIframe) {
      // Use Responsive Iframe Embed with autoplay initiated from this direct user click
      if (elements.videoChallengePlayer) elements.videoChallengePlayer.classList.add('hidden');
      elements.videoChallengeIframe.classList.remove('hidden');

      const embedUrlWithAutoplay = video.embedUrl.includes('autoplay=1')
        ? video.embedUrl
        : `${video.embedUrl}${video.embedUrl.includes('?') ? '&' : '?'}autoplay=1`;

      elements.videoChallengeIframe.src = embedUrlWithAutoplay;

      // When iframe completes loading
      elements.videoChallengeIframe.onload = () => {
        if (elements.videoLoadingIndicator) elements.videoLoadingIndicator.classList.add('hidden');
        isVideoPlaying = true;
        // REQUIREMENT 5: Pause background alarm audio once video starts playing
        fajrAlarm.onVideoPlaybackStarted();
      };

      // Loading timeout safety (5s)
      setTimeout(() => {
        if (elements.videoLoadingIndicator && !elements.videoLoadingIndicator.classList.contains('hidden')) {
          elements.videoLoadingIndicator.classList.add('hidden');
          fajrAlarm.onVideoPlaybackStarted();
        }
      }, 5000);
    }
  }

  // Play button overlay event
  elements.videoPlayBtnOverlay?.addEventListener('click', handleVideoPlayTrigger);

  // Video retry event
  elements.videoRetryBtn?.addEventListener('click', handleVideoPlayTrigger);

  elements.startVideoChallengeBtn?.addEventListener('click', async () => {
    elements.fajrChallengeModal?.classList.add('hidden');
    elements.videoQuizModal?.classList.remove('hidden');
    resetVideoPlayerState();

    try {
      // Note: Background alarm audio is preserved active during opening per Requirement 5
      const session = await fajrAlarm.startVideoChallenge();
      state.activeQuizSession = session.quizSession;
      state.selectedQuizAnswers = {};
      state.currentVideoLesson = session.video;

      // Update Video Header
      if (elements.videoModalTitle) elements.videoModalTitle.textContent = session.video.title;
      if (elements.videoModalPublisher) elements.videoModalPublisher.textContent = session.video.publisher;
      if (elements.videoModalDuration) {
        elements.videoModalDuration.textContent = `⏱️ مدة المقطع: ${session.video.durationSeconds} ثانية (≤ 180 ثانية)`;
      }
      if (elements.videoExternalLink) {
        elements.videoExternalLink.href = session.video.sourceUrl || session.video.embedUrl;
      }

      // Render 5 Questions
      if (elements.videoQuizQuestionsList) {
        elements.videoQuizQuestionsList.innerHTML = '';
        session.quizSession.questions.forEach((q, qIndex) => {
          const qBox = document.createElement('div');
          qBox.className = "p-4 rounded-2xl bg-emerald-950/80 border border-emerald-800/80 space-y-3";
          
          let optionsHtml = '';
          q.options.forEach((opt, oIndex) => {
            optionsHtml += `
              <label class="p-3 rounded-xl bg-emerald-900/60 hover:bg-emerald-800/80 border border-emerald-700/60 flex items-center gap-3 cursor-pointer transition text-xs text-emerald-100">
                <input type="radio" name="question_${qIndex}" value="${oIndex}" class="accent-amber-400 w-4 h-4 cursor-pointer">
                <span>${opt}</span>
              </label>
            `;
          });

          qBox.innerHTML = `
            <div class="font-bold text-xs sm:text-sm text-amber-300 flex items-start gap-2">
              <span class="w-6 h-6 rounded-lg bg-emerald-800 text-amber-300 flex items-center justify-center shrink-0 font-mono text-xs">${qIndex + 1}</span>
              <p class="leading-relaxed font-ui">${q.question}</p>
            </div>
            <div class="space-y-2 pt-1">
              ${optionsHtml}
            </div>
          `;

          // Bind radio change
          qBox.querySelectorAll('input[type="radio"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
              state.selectedQuizAnswers[qIndex] = parseInt(e.target.value);
            });
          });

          elements.videoQuizQuestionsList.appendChild(qBox);
        });
      }

      if (elements.videoQuizFeedback) {
        elements.videoQuizFeedback.classList.add('hidden');
      }
    } catch (err) {
      alert(err.message || "تعذر بدء تحدي الفيديو. يرجى تجربة تحدي سجادة الصلاة.");
    }
  });

  // Submit Video Quiz
  elements.submitVideoQuizBtn?.addEventListener('click', () => {
    if (!state.activeQuizSession) return;

    // Check all 5 questions are answered
    const answeredCount = Object.keys(state.selectedQuizAnswers).length;
    if (answeredCount < 5) {
      alert(`يرجى الإجابة عن جميع الأسئلة الخمسة قبل الإرسال (أجبت عن ${answeredCount} من 5).`);
      return;
    }

    const evaluation = fajrAlarm.submitVideoQuiz(state.selectedQuizAnswers);

    if (evaluation.passed) {
      // 4/5 or 5/5 -> SUCCESS!
      resetVideoPlayerState();
      elements.videoQuizModal?.classList.add('hidden');
      prayerCompanion.recordAwakeningCompleted('video');
      renderPrayerTracker();
      elements.successCelebrationModal?.classList.remove('hidden');
    } else {
      // < 4/5 -> Resume Alarm, Show Feedback
      if (elements.videoQuizFeedback) {
        elements.videoQuizFeedback.className = "p-4 rounded-2xl bg-red-950/80 border-2 border-red-800 text-red-200 text-xs space-y-2";
        elements.videoQuizFeedback.innerHTML = `
          <div class="font-bold text-sm text-red-300 flex items-center gap-2">
            <span>⚠️</span>
            <span>النتيجة: ${evaluation.score} من 5 إجابات صحيحة (مطلوب 4 على الأقل)</span>
          </div>
          <p class="leading-relaxed font-ui">
            تم استئناف صوت المنبه لعدم اجتياز الحد الأدنى المطلوب. يرجى مراجعة الفيديو وإعادة المحاولة أو الانتقال لتحدي سجادة الصلاة لإيقاف المنبه.
          </p>
        `;
        elements.videoQuizFeedback.classList.remove('hidden');
      }
    }
  });

  // Switch between challenges
  elements.switchToPhotoFromVideoBtn?.addEventListener('click', () => {
    resetVideoPlayerState();
    elements.videoQuizModal?.classList.add('hidden');
    elements.startPhotoChallengeBtn?.click();
  });

  // ==========================================
  // CHALLENGE 2: PRAYER RUG PHOTO CHALLENGE (Camera Only)
  // ==========================================
  let activeCameraStream = null;

  async function openLiveCameraStream() {
    if (elements.cameraPermissionError) elements.cameraPermissionError.classList.add('hidden');
    if (elements.photoVerificationFeedback) elements.photoVerificationFeedback.classList.add('hidden');

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("متصفحك الحالي أو البيئة الحالية لا تدعم واجهة الكاميرا المباشرة (MediaDevices.getUserMedia). يرجى فتح التطبيق عبر متصفح حديث (Chrome/Edge/Safari).");
      }

      // Request device camera (prefer back/environment camera)
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });

      activeCameraStream = stream;

      if (elements.prayerRugCameraStream) {
        elements.prayerRugCameraStream.srcObject = stream;
        elements.prayerRugCameraStream.classList.remove('hidden');
        await elements.prayerRugCameraStream.play().catch(e => console.warn("Camera video play exception:", e));
      }

      if (elements.photoEmptyPlaceholder) elements.photoEmptyPlaceholder.classList.add('hidden');
      if (elements.prayerRugPreviewImg) elements.prayerRugPreviewImg.classList.add('hidden');
      if (elements.retakeCameraPhotoBtn) elements.retakeCameraPhotoBtn.classList.add('hidden');

      // Update button text to capture action
      if (elements.cameraActionIcon) elements.cameraActionIcon.textContent = '📸';
      if (elements.cameraActionText) elements.cameraActionText.textContent = 'التقاط الصورة الآن';

      // REQUIREMENT 5: Pause background alarm audio smoothly once camera preview initializes
      fajrAlarm.onPhotoCameraReady();
    } catch (err) {
      console.warn("Camera access failed:", err);
      stopLiveCameraStream();
      if (elements.cameraPermissionError) {
        elements.cameraPermissionError.classList.remove('hidden');
        const desc = document.getElementById('camera-error-desc');
        if (desc) {
          desc.textContent = err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError'
            ? 'تم رفض إذن الوصول إلى الكاميرا. يرجى الدخول إلى إعدادات المتصفح وإعطاء الإذن للتطبيق باستخدام الكاميرا لالتقاط سجادة الصلاة.'
            : (err.message || 'تعذر تشغيل كاميرا الجهاز. تأكد من عدم استخدام الكاميرا في تطبيق آخر ومن اتصال الكاميرا.');
        }
      }
    }
  }

  function stopLiveCameraStream() {
    if (activeCameraStream) {
      activeCameraStream.getTracks().forEach(track => {
        try { track.stop(); } catch (e) {}
      });
      activeCameraStream = null;
    }
    if (elements.prayerRugCameraStream) {
      elements.prayerRugCameraStream.pause();
      elements.prayerRugCameraStream.srcObject = null;
      elements.prayerRugCameraStream.classList.add('hidden');
    }
  }

  function capturePhotoFromCamera() {
    if (!elements.prayerRugCameraStream || elements.prayerRugCameraStream.classList.contains('hidden')) {
      // Camera stream is not active yet, open it
      openLiveCameraStream();
      return;
    }

    // Take snapshot from video frame to canvas
    const video = elements.prayerRugCameraStream;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const photoDataUrl = canvas.toDataURL('image/jpeg', 0.9);

    if (elements.prayerRugPreviewImg) {
      elements.prayerRugPreviewImg.src = photoDataUrl;
      elements.prayerRugPreviewImg.classList.remove('hidden');
    }

    // Stop live stream after photo is captured
    stopLiveCameraStream();

    // Show Retake Button and Update Action Button
    if (elements.retakeCameraPhotoBtn) elements.retakeCameraPhotoBtn.classList.remove('hidden');
    if (elements.cameraActionIcon) elements.cameraActionIcon.textContent = '📷';
    if (elements.cameraActionText) elements.cameraActionText.textContent = 'إعادة التقاط صورة جديدة';
  }

  elements.startPhotoChallengeBtn?.addEventListener('click', () => {
    elements.fajrChallengeModal?.classList.add('hidden');
    elements.photoChallengeModal?.classList.remove('hidden');

    const challenge = fajrAlarm.startPhotoChallenge(
      (remaining) => {
        const mins = String(Math.floor(remaining / 60)).padStart(2, '0');
        const secs = String(remaining % 60).padStart(2, '0');
        if (elements.photoTimerCountdownDisplay) {
          elements.photoTimerCountdownDisplay.textContent = `${mins}:${secs}`;
        }
      },
      () => {
        if (elements.photoTimerCountdownDisplay) {
          elements.photoTimerCountdownDisplay.textContent = "00:00 (انتهت المهلة)";
        }
        if (elements.photoVerificationFeedback) {
          elements.photoVerificationFeedback.className = "p-3.5 rounded-xl bg-red-950/80 border border-red-800 text-red-200 text-xs";
          elements.photoVerificationFeedback.textContent = "انتهت مهلة الـ 3 دقائق! تم استئناف صوت المنبه. يرجى التقاط الصورة والتحقق لإيقاف المنبه.";
          elements.photoVerificationFeedback.classList.remove('hidden');
        }
      }
    );

    if (elements.photoInstructionTitle) elements.photoInstructionTitle.textContent = `📋 ${challenge.instruction.title}`;
    if (elements.photoInstructionDesc) elements.photoInstructionDesc.textContent = challenge.instruction.description;
    if (elements.photoVerificationFeedback) elements.photoVerificationFeedback.classList.add('hidden');
    if (elements.prayerRugPreviewImg) elements.prayerRugPreviewImg.classList.add('hidden');
    if (elements.retakeCameraPhotoBtn) elements.retakeCameraPhotoBtn.classList.add('hidden');
    if (elements.photoEmptyPlaceholder) elements.photoEmptyPlaceholder.classList.remove('hidden');
    if (elements.cameraActionIcon) elements.cameraActionIcon.textContent = '📷';
    if (elements.cameraActionText) elements.cameraActionText.textContent = 'تشغيل الكاميرا والتقاط صورة';

    // Auto-open live camera stream upon opening photo challenge modal
    openLiveCameraStream();
  });

  elements.triggerCameraCaptureBtn?.addEventListener('click', capturePhotoFromCamera);

  elements.retakeCameraPhotoBtn?.addEventListener('click', () => {
    openLiveCameraStream();
  });

  elements.cameraRetryPermBtn?.addEventListener('click', () => {
    openLiveCameraStream();
  });

  elements.verifyPrayerRugBtn?.addEventListener('click', async () => {
    if (!elements.prayerRugPreviewImg || elements.prayerRugPreviewImg.classList.contains('hidden') || !elements.prayerRugPreviewImg.src) {
      alert('يرجى التقاط صورة لسجادة الصلاة أولاً بالضغط على زر "تشغيل الكاميرا والتقاط صورة".');
      return;
    }

    const verifyBtn = elements.verifyPrayerRugBtn;
    const originalBtnText = verifyBtn.textContent;
    verifyBtn.disabled = true;
    verifyBtn.textContent = '⏳ جاري التحقق من سجادة الصلاة...';

    try {
      const result = await fajrAlarm.verifyPrayerRugImage(elements.prayerRugPreviewImg);

      if (result.verified) {
        stopLiveCameraStream();
        elements.photoChallengeModal?.classList.add('hidden');
        prayerCompanion.recordAwakeningCompleted('photo');
        renderPrayerTracker();
        elements.successCelebrationModal?.classList.remove('hidden');
      } else {
        if (elements.photoVerificationFeedback) {
          elements.photoVerificationFeedback.className = "p-3.5 rounded-xl bg-red-950/80 border border-red-800 text-red-200 text-xs";
          elements.photoVerificationFeedback.textContent = result.message;
          elements.photoVerificationFeedback.classList.remove('hidden');
        }
        if (elements.retakeCameraPhotoBtn) {
          elements.retakeCameraPhotoBtn.classList.remove('hidden');
        }
        if (elements.cameraActionIcon) elements.cameraActionIcon.textContent = '🔄';
        if (elements.cameraActionText) elements.cameraActionText.textContent = 'إعادة التقاط صورة السجادة';
      }
    } finally {
      verifyBtn.disabled = false;
      verifyBtn.textContent = originalBtnText;
    }
  });

  // Video challenge disabled — only Prayer Rug Camera Challenge is active.
  elements.switchToVideoFromPhotoBtn?.classList.add('hidden');

  // ==========================================
  // EXACT SUCCESS CELEBRATION MODAL
  // ==========================================
  elements.successReturnToCompanionBtn?.addEventListener('click', () => {
    elements.successCelebrationModal?.classList.add('hidden');
    switchMainSection('prayer');
  });

  elements.successAskAiFollowupBtn?.addEventListener('click', () => {
    elements.successCelebrationModal?.classList.add('hidden');
    switchMainSection('ai-chat');
    
    // Seed prompt in AI chat about the lesson
    const lessonTitle = state.currentVideoLesson?.title || "فضل صلاة الفجر وسنتها";
    const lessonQuery = `السلام عليكم، لقد أتممت اليوم تحدي استيقاظ صلاة الفجر بنجاح حول درس: «${lessonTitle}»، أرجو التفضل ببيان المزيد من الهدايات القرآنية والأحاديث الصحيحة المتعلقة بهذا الدرس العظيم.`;
    
    if (elements.aiChatInput) {
      elements.aiChatInput.value = lessonQuery;
    }
    sendUserAIMessage(lessonQuery);
  });

  elements.successLogFajrCb?.addEventListener('change', (e) => {
    if (e.target.checked) {
      const today = prayerCompanion.getTodayRecord();
      if (!today.fajr) {
        prayerCompanion.togglePrayer('fajr');
        renderPrayerTracker();
      }
    }
  });

  // ==========================================
  // ADHAN, 5-MIN PRAYER NOTIFICATIONS & SALAWAT REMINDERS
  // ==========================================
  function initPrayerAndSalawatControls() {
    const adhanToggle = document.getElementById('toggle-adhan-enabled');
    const prePrayerToggle = document.getElementById('toggle-pre-prayer-notif');
    const enableNotifsBtn = document.getElementById('enable-browser-notifs-btn');
    const testAdhanBtn = document.getElementById('test-adhan-btn');
    const notifStatusBadge = document.getElementById('browser-notif-status');

    const salawatToggle = document.getElementById('toggle-salawat-reminder');
    const salawatIntervalSelect = document.getElementById('salawat-interval-select');
    const testSalawatBtn = document.getElementById('test-salawat-btn');

    const alertBanner = document.getElementById('mizan-live-alert-banner');
    const alertTitle = document.getElementById('mizan-alert-title');
    const alertBody = document.getElementById('mizan-alert-body');
    const alertCloseBtn = document.getElementById('mizan-alert-close-btn');
    const alertActions = document.getElementById('mizan-alert-actions');
    const alertPlayAdhanBtn = document.getElementById('mizan-alert-play-adhan-btn');
    const alertStopAdhanBtn = document.getElementById('mizan-alert-stop-adhan-btn');

    function updateNotifStatusBadge() {
      if (!notifStatusBadge) return;
      if (typeof Notification === 'undefined') {
        notifStatusBadge.textContent = 'حالة الإشعارات: غير مدعوم بالمتصفح';
      } else if (Notification.permission === 'granted') {
        notifStatusBadge.textContent = 'حالة الإشعارات: مفعلة ✓';
        notifStatusBadge.className = 'px-2.5 py-1 rounded-full bg-emerald-800/80 border border-amber-400/50 text-[11px] text-amber-300 font-bold';
      } else if (Notification.permission === 'denied') {
        notifStatusBadge.textContent = 'حالة الإشعارات: مرفوضة من المتصفح';
        notifStatusBadge.className = 'px-2.5 py-1 rounded-full bg-red-950/80 border border-red-700/60 text-[11px] text-red-200 font-bold';
      } else {
        notifStatusBadge.textContent = 'حالة الإشعارات: في انتظار الإذن';
      }
    }

    function showLiveAlertBanner(evt) {
      if (!alertBanner) return;
      if (alertTitle) alertTitle.textContent = evt.title || '';
      if (alertBody) alertBody.textContent = evt.body || '';
      alertBanner.classList.remove('hidden');

      if (evt.type === 'adhan') {
        alertActions?.classList.remove('hidden');
        if (evt.adhanResult?.autoplayBlocked) {
          alertPlayAdhanBtn?.classList.remove('hidden');
          alertStopAdhanBtn?.classList.add('hidden');
        } else {
          alertPlayAdhanBtn?.classList.add('hidden');
          alertStopAdhanBtn?.classList.remove('hidden');
        }
      } else {
        alertActions?.classList.add('hidden');
        alertPlayAdhanBtn?.classList.add('hidden');
        alertStopAdhanBtn?.classList.add('hidden');
        setTimeout(() => {
          alertBanner.classList.add('hidden');
        }, 12000);
      }
    }

    prayerCompanion.onNotification(showLiveAlertBanner);

    alertCloseBtn?.addEventListener('click', () => {
      alertBanner?.classList.add('hidden');
    });

    alertPlayAdhanBtn?.addEventListener('click', async () => {
      const res = await prayerCompanion.playAdhan();
      if (res.playing) {
        alertPlayAdhanBtn.classList.add('hidden');
        alertStopAdhanBtn?.classList.remove('hidden');
      }
    });

    alertStopAdhanBtn?.addEventListener('click', () => {
      prayerCompanion.stopAdhan();
      if (testAdhanBtn) testAdhanBtn.textContent = '🔊 تجربة الأذان';
      alertBanner?.classList.add('hidden');
    });

    // Restore persisted settings
    if (adhanToggle) adhanToggle.checked = !!prayerCompanion.prayerNotifSettings.adhanEnabled;
    if (prePrayerToggle) prePrayerToggle.checked = !!prayerCompanion.prayerNotifSettings.prePrayerReminderEnabled;
    if (salawatToggle) salawatToggle.checked = !!prayerCompanion.salawatSettings.enabled;
    if (salawatIntervalSelect) salawatIntervalSelect.value = String(prayerCompanion.salawatSettings.intervalMinutes);
    updateNotifStatusBadge();

    adhanToggle?.addEventListener('change', (e) => {
      prayerCompanion.savePrayerNotifSettings({ adhanEnabled: e.target.checked });
      if (!e.target.checked) prayerCompanion.stopAdhan();
    });

    prePrayerToggle?.addEventListener('change', (e) => {
      prayerCompanion.savePrayerNotifSettings({ prePrayerReminderEnabled: e.target.checked });
    });

    enableNotifsBtn?.addEventListener('click', async () => {
      const perm = await prayerCompanion.requestNotificationPermission();
      updateNotifStatusBadge();
      if (perm.permission === 'granted') {
        prayerCompanion.dispatchNotification(
          'تم تفعيل إشعارات الصلاة والتذكير ✓',
          'ستصلك تنبيهات قبل كل صلاة بـ 5 دقائق وتذكيرات الصلاة على النبي ﷺ ما دام التبويب مفتوحاً.',
          'info'
        );
      }
    });

    testAdhanBtn?.addEventListener('click', async () => {
      if (prayerCompanion.isAdhanPlaying) {
        prayerCompanion.stopAdhan();
        testAdhanBtn.textContent = '🔊 تجربة الأذان';
        return;
      }
      testAdhanBtn.textContent = '⏳ جاري التشغيل...';
      const res = await prayerCompanion.playAdhan('تجربة');
      if (res.playing) {
        testAdhanBtn.textContent = '⏹ إيقاف الأذان';
        showLiveAlertBanner({
          title: '🔊 تشغيل تجريبي للأذان',
          body: 'صوت الأذان يعمل الآن بنجاح.',
          type: 'adhan',
          adhanResult: res
        });
      } else {
        testAdhanBtn.textContent = '🔊 تجربة الأذان';
        alert('تعذر تشغيل صوت الأذان. يرجى التحقق من اتصال الإنترنت أو إذن الصوت في المتصفح.');
      }
    });

    salawatToggle?.addEventListener('change', (e) => {
      prayerCompanion.saveSalawatSettings({ enabled: e.target.checked, lastRemindedAt: Date.now() });
    });

    salawatIntervalSelect?.addEventListener('change', (e) => {
      prayerCompanion.saveSalawatSettings({ intervalMinutes: Number(e.target.value), lastRemindedAt: Date.now() });
    });

    testSalawatBtn?.addEventListener('click', () => {
      prayerCompanion.triggerSalawatReminder();
    });

    prayerCompanion.startScheduler();
  }

  // Initialize First Run (AI Chat is the default homepage)
  switchMainSection('ai-chat');
  renderSurahDirectory();
  loadSurah(1); // Pre-load Al-Fatihah in background
  renderQuizSurahDirectory(); // Pre-load Surah Quiz directory
  updateKhatmahUI();
  renderPrayerTimesAndQibla();
  renderPrayerTracker();
  initPrayerAndSalawatControls();

  // Restore saved alarm sound selection and custom audio file name if present
  if (elements.alarmSoundSelect) {
    elements.alarmSoundSelect.value = fajrAlarm.audioMode;
    if (fajrAlarm.audioMode === 'custom' && elements.customAudioBox) {
      elements.customAudioBox.classList.remove('hidden');
    }
  }
  if (fajrAlarm.customAudioName && elements.customAudioFilename) {
    elements.customAudioFilename.textContent = `الملف المختار: ${fajrAlarm.customAudioName}`;
    elements.customAudioFilename.classList.remove('hidden');
  }
});

