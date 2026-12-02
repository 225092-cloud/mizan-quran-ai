/**
 * Mizan: Quran AI - Surah-Based Quran Quiz Engine
 * 
 * Implements the complete 4-step Quran Quiz:
 * Step 1: Searchable 114 Surahs directory with Arabic name and Ayah count.
 * Step 2: Question generation scaled to Surah length (Short: 3-5, Med: 5-8, Long: 10-15),
 *         with Quick Practice (5 questions) vs Comprehensive modes.
 * Step 3: Answering & Submission Flow (CRITICAL RULE):
 *         Selecting an answer ONLY records selection visually.
 *         NO green/red indicators or reveal of correct answers before submission!
 * Step 4: Results & Review: Score summary, detailed review of every question,
 *         explanations & Tafsir, retake (with fresh randomization), and choose another surah.
 */

class MizaSurahQuiz {
  constructor() {
    this.currentSurah = null;
    this.currentSurahData = null;
    this.quizMode = 'quick'; // 'quick' (5 questions) or 'comp' (scaled to surah length)
    this.questions = [];
    this.userAnswers = {}; // Map of questionIndex -> selectedOptionIndex
    this.isSubmitted = false;
    this.score = 0;
  }

  /**
   * Calculates question count based on Surah length and selected mode
   */
  getQuestionCountForSurah(ayahCount, mode = 'quick') {
    if (mode === 'quick') {
      return Math.min(5, Math.max(3, ayahCount));
    }

    // Comprehensive mode: scaled to length
    if (ayahCount <= 10) {
      return Math.min(ayahCount, 4); // Short: 3-5 questions
    } else if (ayahCount <= 50) {
      return Math.min(8, Math.max(5, Math.floor(ayahCount / 4))); // Medium: 5-8 questions
    } else {
      return Math.min(15, Math.max(10, Math.floor(ayahCount / 10))); // Long: 10-15 questions
    }
  }

  /**
   * Loads full Surah data and prepares the questions
   */
  async startQuiz(surahNumber, mode = 'quick') {
    this.quizMode = mode;
    this.userAnswers = {};
    this.isSubmitted = false;
    this.score = 0;

    const surahMeta = QURAN_DATA.surahs.find(s => s.number === surahNumber);
    if (!surahMeta) throw new Error("السورة غير موجودة.");

    this.currentSurah = surahMeta;

    // Load full Ayahs and Tafsir via QURAN_DATA
    try {
      this.currentSurahData = await QURAN_DATA.getSurah(surahNumber);
    } catch (err) {
      console.warn("Could not fetch remote surah, using fallback/preloaded:", err);
      this.currentSurahData = QURAN_DATA.preloadedSurahs[surahNumber] || {
        number: surahNumber,
        name: surahMeta.name,
        ayahs: []
      };
    }

    this.questions = this.generateQuestions(this.currentSurahData, mode);
    return {
      surah: this.currentSurah,
      mode: this.quizMode,
      totalQuestions: this.questions.length,
      questions: this.questions
    };
  }

  /**
   * Generates questions for the selected Surah covering:
   * 1. Verse completion (إكمال الآية التالية)
   * 2. Meaning & Tafsir (معنى الآية والتدبر)
   * 3. Verse order (ترتيب الآيات)
   * 4. Ayah identification (معرفة آيات السورة)
   */
  generateQuestions(surahData, mode) {
    const ayahs = surahData.ayahs || [];
    const surahMeta = this.currentSurah;
    const ayahCount = ayahs.length || surahMeta.numberOfAyahs;
    const targetCount = this.getQuestionCountForSurah(ayahCount, mode);

    const questionPool = [];

    // Helper: get other random ayahs from Quran as distractors
    const otherSurahs = QURAN_DATA.surahs.filter(s => s.number !== surahMeta.number);

    // If we have ayahs loaded for this Surah
    if (ayahs.length >= 2) {
      // 1. Verse Completion Questions across beginning, middle, and end
      const sampleStep = Math.max(1, Math.floor((ayahs.length - 1) / targetCount));
      
      for (let i = 0; i < ayahs.length - 1; i += sampleStep) {
        const currentAyah = ayahs[i];
        const nextAyah = ayahs[i + 1];

        // Gather 3 plausible distractors
        const distractors = [];
        // from other ayahs in this surah or nearby
        ayahs.forEach((a, idx) => {
          if (idx !== i + 1 && idx !== i && distractors.length < 3) {
            distractors.push(a.text);
          }
        });

        // If not enough distractors from same surah, pick from preloaded or classic verses
        const fallbackDistractors = [
          "إِنَّ اللَّهَ مَعَ الصَّابِرِينَ",
          "وَمَا أَرْسَلْنَاكَ إِلَّا رَحْمَةً لِّلْعَالَمِينَ",
          "إِنَّا أَعْطَيْنَاكَ الْكَوْثَرَ",
          "اللَّهُ الصَّمَدُ",
          "مَـٰلِكِ يَوْمِ ٱلدِّينِ",
          "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ",
          "فَإِنَّ مَعَ الْعُسْرِ يُسْرًا"
        ];
        while (distractors.length < 3) {
          const fb = fallbackDistractors[Math.floor(Math.random() * fallbackDistractors.length)];
          if (!distractors.includes(fb) && fb !== nextAyah.text) {
            distractors.push(fb);
          }
        }

        const options = this.shuffleOptions(nextAyah.text, distractors.slice(0, 3));

        questionPool.push({
          type: "verse_completion",
          typeLabel: "إكمال الآية التالية",
          prompt: `ما هي الآية التالية مباشرة لقوله تعالى:`,
          quoteText: `﴿ ${currentAyah.text} ﴾`,
          surahPosition: `[سورة ${surahMeta.name} - آية: ${currentAyah.numberInSurah}]`,
          options: options.shuffledList,
          correctAnswerIndex: options.correctIndex,
          correctAnswerText: nextAyah.text,
          explanation: `الآية التالية لقوله تعالى ﴿${currentAyah.text}﴾ هي: ﴿${nextAyah.text}﴾ [آية رقم: ${nextAyah.numberInSurah} من سورة ${surahMeta.name}].`
        });
      }

      // 2. Meaning & Tafsir Questions
      ayahs.forEach((ayah) => {
        if (ayah.tafsir && !ayah.tafsir.includes('تفسير الآية') && ayah.tafsir.length > 20) {
          const wrongTafsirs = [
            "بيان أحكام المواريث والتركات وتوزيعها بين الورثة بالعدل.",
            "التحذير من إبليس ووسوسته وبداية خلق آدم عليه السلام.",
            "الحث على تجهيز الغزاة وبيان أحكام الجهاد والإنفاق في سبيله.",
            "بيان صفة أهل الجنة ونعيمهم الدائم وما أعد الله لهم فيها."
          ];

          const options = this.shuffleOptions(ayah.tafsir, wrongTafsirs.slice(0, 3));

          questionPool.push({
            type: "tafsir_meaning",
            typeLabel: "فهم المعنى والتفسير",
            prompt: `ما المعنى الإجمالي والتفسير المعتمد لقوله تعالى:`,
            quoteText: `﴿ ${ayah.text} ﴾`,
            surahPosition: `[سورة ${surahMeta.name} - آية: ${ayah.numberInSurah}]`,
            options: options.shuffledList,
            correctAnswerIndex: options.correctIndex,
            correctAnswerText: ayah.tafsir,
            explanation: `المعنى التفسيري المعتمد للآية: "${ayah.tafsir}".`
          });
        }
      });

      // 3. Verse Order & Position Identification
      if (ayahs.length >= 3) {
        const midAyah = ayahs[Math.floor(ayahs.length / 2)];
        const correctPos = midAyah.numberInSurah;
        const fakePositions = [
          Math.max(1, correctPos - 2),
          correctPos + 1,
          correctPos + 3
        ].filter(p => p !== correctPos && p <= ayahs.length);

        const options = this.shuffleOptions(
          `الآية رقم ${correctPos}`,
          fakePositions.map(p => `الآية رقم ${p}`)
        );

        questionPool.push({
          type: "verse_order",
          typeLabel: "ترتيب ورقم الآية في السورة",
          prompt: `في سورة ${surahMeta.name}، ما هو رقم الآية الكريمة التالية:`,
          quoteText: `﴿ ${midAyah.text} ﴾`,
          surahPosition: `[سورة ${surahMeta.name}]`,
          options: options.shuffledList,
          correctAnswerIndex: options.correctIndex,
          correctAnswerText: `الآية رقم ${correctPos}`,
          explanation: `هذه الآية الكريمة هي الآية رقم ${correctPos} من سورة ${surahMeta.name}.`
        });
      }
    }

    // 4. Surah Theme & Identity Questions (Always valid for any Surah)
    const revText = surahMeta.revelationType === 'Meccan' ? 'مكية نزلت قبل الهجرة بمكة المكرمة' : 'مدنية نزلت بعد الهجرة بالمدينة المنورة';
    const fakeRev = surahMeta.revelationType === 'Meccan' ? 'مدنية نزلت بعد الهجرة بالمدينة المنورة' : 'مكية نزلت قبل الهجرة بمكة المكرمة';
    const revOptions = this.shuffleOptions(revText, [
      fakeRev,
      "نزلت نصفها بمكة ونصفها بالحبشة قبل الهجرة",
      "نزلت ببيت المقدس في ليلة الإسراء والمعراج"
    ]);

    questionPool.push({
      type: "surah_theme",
      typeLabel: "علوم السورة ومقاصدها",
      prompt: `سورة ${surahMeta.name} من سور القرآن الكريم، فما هو مكان نزولها ونوعها؟`,
      quoteText: `﴿ سورة ${surahMeta.name} ﴾`,
      surahPosition: `[عدد آياتها: ${ayahCount} آية - ترتيبها: ${surahMeta.number}]`,
      options: revOptions.shuffledList,
      correctAnswerIndex: revOptions.correctIndex,
      correctAnswerText: revText,
      explanation: `سورة ${surahMeta.name} ${revText}، وعدد آياتها ${ayahCount} آية، وترتيبها في المصحف الشريف السورة رقم ${surahMeta.number}.`
    });

    // Verse count question
    const countOptions = this.shuffleOptions(`${ayahCount} آيات`, [
      `${ayahCount + 3} آيات`,
      `${Math.max(1, ayahCount - 2)} آيات`,
      `${ayahCount + 7} آيات`
    ]);

    questionPool.push({
      type: "surah_theme",
      typeLabel: "عدد آيات السورة",
      prompt: `كم يبلغ عدد آيات سورة ${surahMeta.name} الشريفة في المصحف؟`,
      quoteText: `﴿ سورة ${surahMeta.name} ﴾`,
      surahPosition: `[الجزء: ${surahMeta.juz || 1}]`,
      options: countOptions.shuffledList,
      correctAnswerIndex: countOptions.correctIndex,
      correctAnswerText: `${ayahCount} آيات`,
      explanation: `يبلغ عدد آيات سورة ${surahMeta.name} ${ayahCount} آية كريمة.`
    });

    // Shuffle the entire question pool
    const shuffledPool = [...questionPool].sort(() => Math.random() - 0.5);

    // Pick exactly targetCount questions without internal duplicates
    return shuffledPool.slice(0, targetCount);
  }

  /**
   * Shuffles 4 options randomly while tracking the correct index
   */
  shuffleOptions(correctText, distractors) {
    const all = [
      { text: correctText, isCorrect: true },
      ...distractors.map(d => ({ text: d, isCorrect: false }))
    ];

    // Fisher-Yates shuffle
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }

    const shuffledList = all.map(item => item.text);
    const correctIndex = all.findIndex(item => item.isCorrect);

    return {
      shuffledList,
      correctIndex
    };
  }

  /**
   * CRITICAL: Records user selection ONLY.
   * Does NOT evaluate correctness and does NOT reveal green/red.
   */
  selectAnswer(questionIndex, optionIndex) {
    if (this.isSubmitted) return; // Locked after submission
    this.userAnswers[questionIndex] = optionIndex;
  }

  /**
   * Returns current count of answered questions
   */
  getAnsweredCount() {
    return Object.keys(this.userAnswers).length;
  }

  /**
   * Checks whether all questions have been answered
   */
  hasUnansweredQuestions() {
    return this.getAnsweredCount() < this.questions.length;
  }

  /**
   * Evaluates the entire quiz upon clicking "إرسال الإجابات" (Submit)
   */
  submitQuiz() {
    if (this.isSubmitted) return this.getResults();

    this.isSubmitted = true;
    let correctCount = 0;

    const detailedReview = this.questions.map((q, idx) => {
      const userSelected = this.userAnswers[idx]; // undefined if unanswered
      const isCorrect = userSelected === q.correctAnswerIndex;
      if (isCorrect) correctCount++;

      return {
        questionNumber: idx + 1,
        typeLabel: q.typeLabel,
        prompt: q.prompt,
        quoteText: q.quoteText,
        surahPosition: q.surahPosition,
        options: q.options,
        userSelectedIndex: userSelected,
        userSelectedText: userSelected !== undefined ? q.options[userSelected] : "لم تتم الإجابة",
        correctIndex: q.correctAnswerIndex,
        correctText: q.correctAnswerText,
        isCorrect: isCorrect,
        wasAnswered: userSelected !== undefined,
        explanation: q.explanation
      };
    });

    this.score = correctCount;
    const total = this.questions.length;
    const percentage = Math.round((correctCount / total) * 100);

    let encouragement = "";
    if (percentage === 100) {
      encouragement = "ما شاء الله، إتقان تام وامتياز! زادك الله علماً وحفظاً وتدبراً لكتابه الكريم 🌟";
    } else if (percentage >= 80) {
      encouragement = "أحسنت جداً! إتقان مبارك ونتيجة طيبة ومشرّفة، بارك الله فيك 👏";
    } else if (percentage >= 60) {
      encouragement = "جهد طيب ومبارك! راجع الآيات الموضحة أدناه لتثبيت حفظك وإتقانك للسورة 🌿";
    } else {
      encouragement = "فرصة مباركة للتعلم والمراجعة! اقرأ التفسير والشروحات أدناه ثم أعد الاختبار لترسيخ الآيات 💪";
    }

    return {
      score: this.score,
      total: total,
      percentage: percentage,
      encouragement: encouragement,
      review: detailedReview
    };
  }

  getResults() {
    return this.submitQuiz();
  }
}

// Export globally
window.MizaSurahQuiz = MizaSurahQuiz;
