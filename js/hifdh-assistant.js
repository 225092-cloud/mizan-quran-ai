/**
 * Miza: Quran AI - Hifdh & Memorization Testing Engine
 * Word masking, Next Ayah quizzes, and Surah identification.
 */

const HIFDH_QUIZ_BANK = [
  {
    type: "next_ayah",
    prompt: "ما هي الآية التالية بعد قوله تعالى:",
    ayahText: "﴿ قُلْ هُوَ اللَّهُ أَحَدٌ ﴾",
    surah: "سورة الإخلاص",
    options: [
      "اللَّهُ الصَّمَدُ",
      "لَمْ يَلِدْ وَلَمْ يُولَدْ",
      "وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ",
      "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ"
    ],
    correctIndex: 0,
    explanation: "سورة الإخلاص: 1. قُلْ هُوَ اللَّهُ أَحَدٌ 2. اللَّهُ الصَّمَدُ."
  },
  {
    type: "next_ayah",
    prompt: "أكمل قوله تعالى بعد:",
    ayahText: "﴿ إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ ﴾",
    surah: "سورة الفاتحة",
    options: [
      "ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ",
      "صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ",
      "مَـٰلِكِ يَوْمِ ٱلدِّينِ",
      "ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ"
    ],
    correctIndex: 0,
    explanation: "الفاتحة آية 6: ﴿ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ﴾."
  },
  {
    type: "surah_guess",
    prompt: "في أي سورة وردت هذه الآية الكريمة؟",
    ayahText: "﴿ وَالَّذِينَ يَقُولُونَ رَبَّنَا هَبْ لَنَا مِنْ أَزْوَاجِنَا وَذُرِّيَّاتِنَا قُرَّةَ أَعْيُنٍ وَاجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا ﴾",
    options: [
      "سورة الفرقان",
      "سورة المؤمنون",
      "سورة النور",
      "سورة الأحزاب"
    ],
    correctIndex: 0,
    explanation: "وردت في ختام صفات عباد الرحمن في سورة الفرقان (الآية 74)."
  },
  {
    type: "next_ayah",
    prompt: "ما هي الآية التالية لقوله تعالى:",
    ayahText: "﴿ وَالْعَصْرِ * إِنَّ الْإِنسَانَ لَفِي خُسْرٍ ﴾",
    surah: "سورة العصر",
    options: [
      "إِلَّا الَّذِينَ آمَنُوا وَعَمِلُوا الصَّالِحَاتِ وَتَوَاصَوْا بِالْحَقِّ وَتَوَاصَوْا بِالصَّبْرِ",
      "إِنَّا أَعْطَيْنَاكَ الْكَوْثَرَ",
      "وَيْلٌ لِّكُلِّ هُمَزَةٍ لُّمَزَةٍ",
      "فَصَلِّ لِرَبِّكَ وَانْحَرْ"
    ],
    correctIndex: 0,
    explanation: "سورة العصر ثلاث آيات، وختامها: ﴿إِلَّا الَّذِينَ آمَنُوا وَعَمِلُوا الصَّالِحَاتِ وَتَوَاصَوْا بِالْحَقِّ وَتَوَاصَوْا بِالصَّبْرِ﴾."
  },
  {
    type: "surah_guess",
    prompt: "في أي سورة ورد هذا النداء الرباني العظيم؟",
    ayahText: "﴿ قُلْ يَا عِبَادِيَ الَّذِينَ أَسْرَفُوا عَلَىٰ أَنفُسِهِمْ لَا تَقْنَطُوا مِن رَّحْمَةِ اللَّهِ ۚ إِنَّ اللَّهَ يَغْفِرُ الذُّنُوبَ جَمِيعًا ﴾",
    options: [
      "سورة الزمر",
      "سورة غافر",
      "سورة النساء",
      "سورة التوبة"
    ],
    correctIndex: 0,
    explanation: "سورة الزمر (الآية 53)."
  },
  {
    type: "next_ayah",
    prompt: "ما الآية التالية لقوله تعالى:",
    ayahText: "﴿ أَلَمْ نَشْرَحْ لَكَ صَدْرَكَ * وَوَضَعْنَا عَنكَ وِزْرَكَ ﴾",
    surah: "سورة الشرح",
    options: [
      "الَّذِي أَنقَضَ ظَهْرَكَ",
      "وَرَفَعْنَا لَكَ ذِكْرَكَ",
      "فَإِنَّ مَعَ الْعُسْرِ يُسْرًا",
      "فَإِذَا فَرَغْتَ فَانصَبْ"
    ],
    correctIndex: 0,
    explanation: "الآية الثالثة من سورة الشرح: ﴿الَّذِي أَنقَضَ ظَهْرَكَ﴾."
  }
];

class MizaHifdhAssistant {
  constructor() {
    this.score = 0;
    this.currentQuestionIndex = 0;
    this.questions = [...HIFDH_QUIZ_BANK].sort(() => Math.random() - 0.5);
  }

  getCurrentQuestion() {
    return this.questions[this.currentQuestionIndex % this.questions.length];
  }

  submitAnswer(chosenIndex) {
    const q = this.getCurrentQuestion();
    const isCorrect = chosenIndex === q.correctIndex;
    if (isCorrect) {
      this.score += 10;
    }
    return {
      isCorrect,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      score: this.score
    };
  }

  nextQuestion() {
    this.currentQuestionIndex++;
    return this.getCurrentQuestion();
  }

  /**
   * Masks words in an Ayah for self-practice memorization
   * E.g. masks roughly every 2nd or 3rd word
   */
  static maskAyahText(ayahText, maskRatio = 0.4) {
    const words = ayahText.trim().split(/\s+/);
    return words.map((word, idx) => {
      // Don't mask very short words like punctuation or single letters
      const shouldMask = (idx % 2 === 1) || (Math.random() < maskRatio && word.length > 2);
      if (shouldMask) {
        return `<span class="hifdh-masked-word" onclick="this.classList.toggle('revealed')" title="انقر للإظهار">${word}</span>`;
      }
      return word;
    }).join(' ');
  }
}

window.MizaHifdhAssistant = MizaHifdhAssistant;
window.HIFDH_QUIZ_BANK = HIFDH_QUIZ_BANK;
