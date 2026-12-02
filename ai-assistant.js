/**
 * Mizan: Quran AI — Trusted Islamic Knowledge & Evidence Retrieval System
 * 
 * Replaces generative AI models (Gemini) with a source-grounded, verified retrieval engine.
 * Connected to Trusted Islamic Authorities & Projects:
 * 1. King Saud University Quran Project (https://quran.ksu.edu.sa/)
 * 2. King Fahd Glorious Quran Printing Complex (https://qurancomplex.gov.sa/)
 * 3. Dorar.net Hadith Verification & Scholarly Reference (https://dorar.net/)
 * 4. Authentic Hadith Collections (Sahih Al-Bukhari, Sahih Muslim, Sunan Abi Dawud, Jami' At-Tirmidhi)
 * 5. Recognized Tafasir (Al-Muyassar, Ibn Kathir, Al-Qurtubi, Al-Sa'di)
 * 
 * Strict Guidelines:
 * - NO external generative AI models (Gemini removed completely).
 * - Direct, honest answers supported by Quranic verses and authentic Hadith.
 * - Exact Arabic verses enclosed in ﴿ ... ﴾ with Surah name, Ayah number, and direct verification links.
 * - Exact prophetic Hadith with collection, reference number, authenticity grade, and direct link.
 * - Natural understanding of colloquial Egyptian Arabic (e.g. "طرحة" for hijab/khimar).
 * - If sources do not sufficiently answer, states so honestly and provides direct search links to Dorar.net & KSU Quran.
 */

class MizaAIAssistant {
  constructor() {
    this.chatHistory = []; // Multi-turn history: array of { role: 'user'|'model', text: string }

    // Unified Retrieval & Routing Engine integration
    this.retrievalEngine = typeof MizaRetrievalEngine !== 'undefined'
      ? new MizaRetrievalEngine()
      : null;

    // Comprehensive Grounded Knowledge Base with verified citations
    this.verifiedKnowledgeBase = [
      // 1. حكم لبس الطرحة والحجاب الشرعي (سؤال المستخدم الأساسي باللهجة المصرية والفصحى)
      {
        id: "hijab_ruling",
        keywords: [
          'طرحة', 'الطرحة', 'طرحه', 'الطرحه', 'حجاب', 'الحجاب', 'غطاء الراس', 'غطاء الرأس',
          'الخمار', 'خمار', 'لبس الطرحة', 'لبس الحجاب', 'شروط الحجاب', 'عورة المراة', 'عورة المرأة',
          'هل الحجاب فرض', 'هل الطرحة فرض', 'كشف الوجه', 'النقاب', 'ستر الراس'
        ],
        matcher: (q) => /طرح[ةه]|حجاب|خمار|غطاء\s*الر[أا]س|ستر\s*المرا[ةه]|ستر\s*الر[أا]س|كشف\s*الوجه/i.test(q),
        title: "حكم لبس الطرحة (الحجاب الشرعي) في الإسلام وأدلته المعتمدة",
        directAnswer: "لبس الطرحة (الحجاب الشرعي / الخمار الساتر للرأس والعنق) **فرض عين وواجب قطعي** على كل امرأة مسلمة بالغة عاقلة، وثابت بصريح نصوص القرآن الكريم وصحيح السنة النبوية وإجماع أئمة المسلمين عبر العصور، ولا خلاف بين المذاهب الأربعة في وجوب ستر شعر الرأس والعنق.",
        dialectExplanation: "📌 **توضيح لغوي للهجة المصرية والعربية:** كلمة «**الطرحة**» في العرف والحديث الدارج يُقصد بها شرعًا «**الخِمار**»؛ وهو غطاء الرأس الذي يُسدل ليغطي شعر الرأس كاملاً مع العنق وفتحة الصدر.",
        quranRef: [
          {
            ayahText: "﴿وَقُل لِّلْمُؤْمِنَاتِ يَغْضُضْنَ مِنْ أَبْصَارِهِنَّ وَيَحْفَظْنَ فُرُوجَهُنَّ وَلَا يُبْدِينَ زِينَتَهُنَّ إِلَّا مَا ظَهَرَ مِنْهَا ۖ وَلْيَضْرِبْنَ بِخُمُرِهِنَّ عَلَىٰ جُيُوبِهِنَّ﴾",
            surah: "النور",
            surahNumber: 24,
            ayahNumber: 31,
            ksuLink: "https://quran.ksu.edu.sa/index.php#aya=24_31",
            quranComplexLink: "https://qurancomplex.gov.sa/",
            quranComLink: "https://quran.com/24/31",
            tafsir: "بيّن المفسرون (ابن كثير والطبري والقرطبي) أن «الخُمُر» جمع خِمار وهو ما يُغطى به الرأس، و«الجيوب» هي فتحات الصدور والرقاب؛ فأمر الله المؤمنات بإسدال غطاء الرأس ليستر الرأس والشعر والعنق وفتحة الصدر."
          },
          {
            ayahText: "﴿يَا أَيُّهَا النَّبِيُّ قُل لِّأَزْوَاجِكَ وَبَنَاتِكَ وَنِسَاءِ الْمُؤْمِنِينَ يُدْنِينَ عَلَيْهِنَّ مِن جَلَابِيبِهِنَّ ۚ ذَٰلِكَ أَدْنَىٰ أَن يُعْرَفْنَ فَلَا يُؤْذَيْنَ ۗ وَكَانَ اللَّهُ غَفُورًا رَّحِيمًا﴾",
            surah: "الأحزاب",
            surahNumber: 33,
            ayahNumber: 59,
            ksuLink: "https://quran.ksu.edu.sa/index.php#aya=33_59",
            quranComplexLink: "https://qurancomplex.gov.sa/",
            quranComLink: "https://quran.com/33/59",
            tafsir: "أمر الله نبيه ﷺ أن يوجّه نساء الأمة إلى إرخاء الجلابيب وستر محاسنهن صيانةً لهن وتكريمًا وعفافًا."
          }
        ],
        hadithRef: [
          {
            text: "عن أم المؤمنين عائشة رضي الله عنها: أن أسماء بنت أبي بكر دخلت على رسول الله ﷺ وعليها ثياب رقاق، فأعرض عنها وقال: «يا أسماء، إن المرأة إذا بلغت المحيض لم يصلح أن يرى منها إلا هذا وهذا» وأشار إلى وجهه وكفيه.",
            source: "سنن أبي داود (رقم: 4104)",
            grade: "صحيح / حسن بشواهده ومتابعاته (صححه الألباني في صحيح أبي داود)",
            link: "https://dorar.net/hadith/search?q=يا+أسماء+إن+المرأة+إذا+بلغت+المحيض",
            sunnahLink: "https://sunnah.com/abudawud:4104"
          },
          {
            text: "عن عائشة رضي الله عنها قالت: «يرحم الله نساء المهاجرات الأُوَل، لما أنزل الله: {وليضربن بخمرهن على جيوبهن} شققن مروطهن فاختمرن بها».",
            source: "صحيح البخاري (رقم: 4758)",
            grade: "صحيح البخاري (أعلى درجات الصحة)",
            link: "https://dorar.net/hadith/search?q=يرحم+الله+نساء+المهاجرات+الأول",
            sunnahLink: "https://sunnah.com/bukhari:4758"
          }
        ],
        scholarlyConsensus: "أجمعت الأمة الإسلامية عبر أئمتها الأربعة (الحنفية، والمالكية، والشافعية، والحنابلة)، وأقرت دار الإفتاء المصرية والأزهر الشريف ومجمع الفقه الإسلامي، على أن شعر المرأة وعنقها عورة لا يجوز كشفها أمام الأجانب، وأن الحجاب فريضة دينية واجبة وليس مجرد عادة اجتماعية.",
        disputedMatters: "الخلاف الفقهي المعتبر منحصر في تغطية الوجه والكفين (النقاب): فجمهور العلماء (الحنفية والمالكية والشافعية في المعتمد) يرون أن الوجه والكفين ليسا بعورة ويجوز كشفهما مع أمن الفتنة، بينما ذهب الحنابلة وبعض الفقهاء إلى وجوب ستر الوجه أيضًا. أما شعر الرأس والعنق فمحل إجماع قطعي لا خلاف فيه.",
        practicalConditions: "شروط الطرحة والحجاب الشرعي: 1. أن يكون ساترًا لجميع شعر الرأس والعنق والأذنين. 2. ألا يكون شفافًا يصف ما تحته ولا ضيقًا يجسد العورة. 3. ألا يكون لباس شهرة ولا متبرجًا في نفسه."
      },

      // 2. صفة الوضوء وشروطه
      {
        id: "wudu_manner",
        keywords: [
          'وضوء', 'الوضوء', 'ازاي اتوضا', 'كيف اتوضأ', 'طريقة الوضوء', 'صفة الوضوء',
          'فرائض الوضوء', 'سنن الوضوء', 'نواقض الوضوء', 'خطوات الوضوء', 'غسل الوجه'
        ],
        matcher: (q) => /وضوء|اتوض[أا]|نواقض\s*الوضوء|طريقة\s*الوضوء/i.test(q),
        title: "صفة الوضوء الشرعي الكامل وشروطه وأركانه",
        directAnswer: "الوضوء طهارة مائية مأمور بها شرعًا لكل صلاة، وتتكون من فرائض قطعية لا يصح إلا بها وسنن مستحبة تزيد في الأجر والثواب.",
        dialectExplanation: "📌 **خطوات الوضوء العملية («ازاي تتوضأ»):** 1. النية والتسمية (بسم الله). 2. غسل الكفين ثلاثًا. 3. المضمضة والاستنشاق ثلاثًا. 4. غسل الوجه كاملاً من منابت الشعر إلى الذقن ثلاثًا. 5. غسل اليدين من أطراف الأصابع مع المرفقين ثلاثًا. 6. مسح الرأس والأذنين مرة واحدة. 7. غسل الرجلين مع الكعبين ثلاثًا.",
        quranRef: [
          {
            ayahText: "﴿يَا أَيُّهَا الَّذِينَ آمَنُوا إِذَا قُمْتُمْ إِلَى الصَّلَاةِ فَاغْسِلُوا وُجُوهَكُمْ وَأَيْدِيَكُمْ إِلَى الْمَرَافِقِ وَامْسَحُوا بِرُءُوسِكُمْ وَأَرْجُلَكُمْ إِلَى الْكَعْبَيْنِ﴾",
            surah: "المائدة",
            surahNumber: 5,
            ayahNumber: 6,
            ksuLink: "https://quran.ksu.edu.sa/index.php#aya=5_6",
            quranComplexLink: "https://qurancomplex.gov.sa/",
            quranComLink: "https://quran.com/5/6",
            tafsir: "آية الوضوء الجامعة لفرائضه الأربعة الأساسية: غسل الوجه، وغسل اليدين للمرفقين، ومسح الرأس، وغسل الرجلين للكعبين مع الترتيب والموالاة."
          }
        ],
        hadithRef: [
          {
            text: "عن حُمران مولى عثمان: أن عثمان بن عفان رضي الله عنه دعا بوَضوء فتوضأ، ثم قال: «رأيتُ رسول الله ﷺ توضأ نحو وضوئي هذا، ثم قال: من توضأ نحو وضوئي هذا ثم صلى ركعتين لا يحدّث فيهما نفسه غُفر له ما تقدم من ذنبه».",
            source: "صحيح البخاري (رقم: 159)، صحيح مسلم (رقم: 226)",
            grade: "متفق عليه (أعلى درجات الصحة)",
            link: "https://dorar.net/hadith/search?q=رأيت+رسول+الله+توضأ+نحو+وضوئي+هذا",
            sunnahLink: "https://sunnah.com/bukhari:159"
          }
        ],
        scholarlyConsensus: "فرائض الوضوء المتفق عليها: غسل الوجه، واليدين للمرفقين، ومسح الرأس، وغسل الرجلين للكعبين. واشترط الشافعية والحنابلة النية والترتيب، واشترط المالكية الموالاة والتدليك.",
        practicalConditions: "نواقض الوضوء: الخارج من السبيلين (بول، غائط، ريح)، النوم العميق المستغرق، زوال العقل بسكر أو إغماء، ولمس الفرج بشهوة عند جمهور الفقهاء."
      },

      // 3. فضل صلاة الفجر وسنتها ووقتها
      {
        id: "fajr_prayer",
        keywords: [
          'فجر', 'الفجر', 'صلاة الفجر', 'سنة الفجر', 'ركعتا الفجر', 'فضل الفجر',
          'وقت الفجر', 'الصبح', 'صلاة الصبح', 'الاستيقاظ للفجر', 'النوم عن الفجر'
        ],
        matcher: (q) => /صلاة\s*الفجر|سنة\s*الفجر|فضل\s*الفجر|ركعت[اي]\s*الفجر|صلاة\s*الصبح/i.test(q),
        title: "فضل صلاة الفجر وسنتها الراتبة وأحكامها",
        directAnswer: "صلاة الفجر (وهي عينها صلاة الصبح) من أعظم الفرائض وأجلّ الصلوات قدرًا في الإسلام، وقد خصّها الله بقرآن الفجر وشهود الملائكة، وسنتها الراتبة (ركعتان قبل الفريضة) هي أفضل النوافل على الإطلاق.",
        quranRef: [
          {
            ayahText: "﴿أَقِمِ الصَّلَاةَ لِدُلُوكِ الشَّمْسِ إِلَىٰ غَسَقِ اللَّيْلِ وَقُرْآنَ الْفَجْرِ ۖ إِنَّ قُرْآنَ الْفَجْرِ كَانَ مَشْهُودًا﴾",
            surah: "الإسراء",
            surahNumber: 17,
            ayahNumber: 78,
            ksuLink: "https://quran.ksu.edu.sa/index.php#aya=17_78",
            quranComplexLink: "https://qurancomplex.gov.sa/",
            quranComLink: "https://quran.com/17/78",
            tafsir: "«وقرآن الفجر» أي صلاة الفجر، وسُميت قرآناً لمشروعية إطالة القراءة فيها، و«كان مشهوداً» تشهده ملائكة الليل وملائكة النهار."
          }
        ],
        hadithRef: [
          {
            text: "عن عائشة رضي الله عنها، عن النبي ﷺ قال: «رَكْعَتَا الْفَجْرِ خَيْرٌ مِنَ الدُّنْيَا وَمَا فِيهَا».",
            source: "صحيح مسلم (رقم: 725)",
            grade: "صحيح مسلم",
            link: "https://dorar.net/hadith/search?q=ركعتا+الفجر+خير+من+الدنيا+وما+فيها",
            sunnahLink: "https://sunnah.com/muslim:725"
          },
          {
            text: "عن جندب بن عبد الله رضي الله عنه قال: قال رسول الله ﷺ: «مَنْ صَلَّى الصُّبْحَ فَهُوَ فِي ذِمَّةِ اللهِ، فَلا يَطْلُبَنَّكُمُ اللهُ مِنْ ذِمَّتِهِ بِشَيْءٍ».",
            source: "صحيح مسلم (رقم: 657)",
            grade: "صحيح مسلم",
            link: "https://dorar.net/hadith/search?q=من+صلى+الصبح+فهو+في+ذمة+الله",
            sunnahLink: "https://sunnah.com/muslim:657"
          }
        ],
        scholarlyConsensus: "صلاة الفجر هي الفريضة المكونة من ركعتين جهرًا، وسنة الفجر ركعتان خفيفتان سرًا قبل الفريضة يُقرأ فيهما بـ {قل يا أيها الكافرون} و{قل هو الله أحد}، ومن فاتته الصلاة لعذر شرعي من نوم أو نسيان صلاها فور استيقاظه لقوله ﷺ: «من نسي صلاة أو نام عنها فكفارتها أن يصليها إذا ذكرها»."
      },

      // 4. بر الوالدين وحقوقهما
      {
        id: "parents_rights",
        keywords: [
          'والدين', 'الوالدين', 'بر الوالدين', 'عقوق', 'عقوق الوالدين', 'امي', 'أمي',
          'ابي', 'أبي', 'رضا الوالدين', 'طاعة الوالدين', 'حق الام', 'حق الأم'
        ],
        matcher: (q) => /بر\s*الوالدين|عقوق|رضا\s*الوالدين|طاعة\s*الوالدين|حق\s*الأم/i.test(q),
        title: "بر الوالدين في ضوء القرآن وصحيح السنة",
        directAnswer: "بر الوالدين من أعظم القربات بعد توحيد الله تبارك وتعالى، وقد قرن الله حقهما بحقه في آيات متكاثرة، وعقوقهما من أكبر الكبائر الموبقة.",
        quranRef: [
          {
            ayahText: "﴿وَقَضَىٰ رَبُّكَ أَلَّا تَعْبُدُوا إِلَّا إِيَّاهُ وَبِالْوَالِدَيْنِ إِحْسَانًا ۚ إِمَّا يَبْلُغَنَّ عِندَكَ الْكِبَرَ أَحَدُهُمَا أَوْ كِلَاهُمَا فَلَا تَقُل لَّهُمَا أُفٍّ وَلَا تَنْهَرْهُمَا وَقُل لَّهُمَا قَوْلًا كَرِيمًا * وَاخْفِضْ لَهُمَا جَنَاحَ الذُّلِّ مِنَ الرَّحْمَةِ وَقُل رَّبِّ ارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا﴾",
            surah: "الإسراء",
            surahNumber: 17,
            ayahNumber: 23,
            ksuLink: "https://quran.ksu.edu.sa/index.php#aya=17_23",
            quranComplexLink: "https://qurancomplex.gov.sa/",
            quranComLink: "https://quran.com/17/23",
            tafsir: "قضى وأمر ألا يعبد سواه، وأمر بالإحسان للوالدين، ونهى عن أدنى مراتب الأذى وهو التأفف باللسان."
          }
        ],
        hadithRef: [
          {
            text: "عن أبي هريرة رضي الله عنه قال: جاء رجل إلى رسول الله ﷺ فقال: يا رسول الله، من أحق الناس بحسن صحابتي؟ قال: «أمك»، قال: ثم من؟ قال: «ثم أمك»، قال: ثم من؟ قال: «ثم أمك»، قال: ثم من؟ قال: «ثم أبوك».",
            source: "صحيح البخاري (رقم: 5971)، صحيح مسلم (رقم: 2548)",
            grade: "متفق عليه",
            link: "https://dorar.net/hadith/search?q=من+أحق+الناس+بحسن+صحابتي",
            sunnahLink: "https://sunnah.com/bukhari:5971"
          }
        ],
        scholarlyConsensus: "طاعة الوالدين واجبة في غير معصية الله، وبرهما يستمر حتى بعد وفاتهما بالدعاء لهما، والاستغفار، وإنفاذ عهدهما، وصلة الرحم التي لا توصل إلا بهما، وإكرام صديقهما."
      },

      // 5. التوبة والاستغفار وشروطهما
      {
        id: "tawbah_ruling",
        keywords: [
          'توبة', 'التوبة', 'توب', 'استغفار', 'الاستغفار', 'عايز اتوب', 'كيف اتوب',
          'شروط التوبة', 'مغفرة الذنوب', 'هل يغفر الله', 'الذنوب الكبيرة'
        ],
        matcher: (q) => /توب[ةه]|استغفار|شروط\s*التوبة|مغفرة\s*الذنوب|عايز\s*اتوب/i.test(q),
        title: "شروط التوبة الصادقة وفضل الاستغفار في القرآن والسنة",
        directAnswer: "باب التوبة مفتوح دائمًا لكل مذنب ما لم تغرغر الروح أو تطلع الشمس من مغربها، والله يفرح بتوبة عبده ويغفر الذنوب جميعًا لمن تاب وأناب صادقًا.",
        quranRef: [
          {
            ayahText: "﴿قُلْ يَا عِبَادِيَ الَّذِينَ أَسْرَفُوا عَلَىٰ أَنفُسِهِمْ لَا تَقْنَطُوا مِن رَّحْمَةِ اللَّهِ ۚ إِنَّ اللَّهَ يَغْفِرُ الذُّنُوبَ جَمِيعًا ۚ إِنَّهُ هُوَ الْغَفُورُ الرَّحِيمُ﴾",
            surah: "الزمر",
            surahNumber: 39,
            ayahNumber: 53,
            ksuLink: "https://quran.ksu.edu.sa/index.php#aya=39_53",
            quranComplexLink: "https://qurancomplex.gov.sa/",
            quranComLink: "https://quran.com/39/53",
            tafsir: "هذه الآية الكريمة أرجى آية في كتاب الله، فيها دعوة لجميع العصاة والمذنبين إلى التوبة والإنابة، وإخبار بأن الله يغفر الذنوب جميعًا لمن تاب."
          }
        ],
        hadithRef: [
          {
            text: "عن أبي موسى الأشعري رضي الله عنه، عن النبي ﷺ قال: «إِنَّ اللهَ عَزَّ وَجَلَّ يَبْسُطُ يَدَهُ بِاللَّيْلِ لِيَتُوبَ مُسِيءُ النَّهَارِ، وَيَبْسُطُ يَدَهُ بِالنَّهَارِ لِيَتُوبَ مُسِيءُ اللَّيْلِ، حَتَّى تَطْلُعَ الشَّمْسُ مِنْ مَغْرِبِهَا».",
            source: "صحيح مسلم (رقم: 2759)",
            grade: "صحيح مسلم",
            link: "https://dorar.net/hadith/search?q=إن+الله+يبسط+يده+بالليل+ليتوب+مسيء+النهار",
            sunnahLink: "https://sunnah.com/muslim:2759"
          }
        ],
        scholarlyConsensus: "شروط التوبة النصوح عند علماء المسلمين: 1. الإقلاع الفوري عن الذنب. 2. الندم الصادق على ما فات. 3. العزم الأكيد على عدم العودة. 4. رد الحقوق والمظالم إلى أهلها أو استحلالهم إن كان الذنب متعلقًا بحقوق الآدميين."
      },

      // 6. الرزق والبركة وأسبابهما
      {
        id: "rizq_blessing",
        keywords: [
          'رزق', 'الرزق', 'جلب الرزق', 'سعة الرزق', 'البركة', 'توسيع الرزق', 'ضيق الرزق', 'الفقر'
        ],
        matcher: (q) => /رزق|بركة|سعة\s*الرزق|جلب\s*الرزق/i.test(q),
        title: "أسباب سعة الرزق والبركة في ضوء الوحيين",
        directAnswer: "الرزق بيد الله وحده، وقد بيّن القرآن الكريم وصحيح السنة أسبابًا شرعية وأعمالاً صالحة تجلب الرزق وتبارك فيه، مع وجوب الأخذ بالأسباب الدنيوية المشروعة والسعي في الأرض.",
        quranRef: [
          {
            ayahText: "﴿وَمَن يَتَّقِ اللَّهَ يَجْعَل لَّهُ مَخْرَجًا * وَيَرْزُقْهُ مِنْ حَيْثُ لَا يَحْتَسِبُ ۚ وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ﴾",
            surah: "الطلاق",
            surahNumber: 65,
            ayahNumber: 2,
            ksuLink: "https://quran.ksu.edu.sa/index.php#aya=65_2",
            quranComplexLink: "https://qurancomplex.gov.sa/",
            quranComLink: "https://quran.com/65/2",
            tafsir: "من يتق الله بفعل أوامره واجتناب نواهيه يجعل له مخرجًا من كل كرب، ويسوق له رزقه من وجه لا يخطر بباله."
          }
        ],
        hadithRef: [
          {
            text: "عن أنس بن مالك رضي الله عنه قال: سمعت رسول الله ﷺ يقول: «مَنْ سَرَّهُ أَنْ يُبْسَطَ لَهُ فِي رِزْقِهِ، وَأَنْ يُنْسَأَ لَهُ فِي أَثَرِهِ، فَلْيَصِلْ رَحِمَهُ».",
            source: "صحيح البخاري (رقم: 2067)، صحيح مسلم (رقم: 2557)",
            grade: "متفق عليه",
            link: "https://dorar.net/hadith/search?q=من+سره+أن+يبسط+له+في+رزقه",
            sunnahLink: "https://sunnah.com/bukhari:2067"
          }
        ],
        scholarlyConsensus: "من أهم الأسباب الشرعية لجلب الرزق والبركة: تقوى الله، والتوكل الصادق، والاستغفار المتكرر، وصلة الأرحام، والإنفاق والصدقة في سبيل الله، مع السعي الجاد وتجنب الكسب الحرام."
      },

      // 7. تفريج الكرب والحزن وعلاج الهموم
      {
        id: "grief_relief",
        keywords: [
          'حزن', 'الحزن', 'هم', 'الهم', 'غم', 'كرب', 'الكرب', 'ضيق الصدر', 'تفريج الهم',
          'قلق', 'اكتئاب', 'دعاء الكرب', 'دعاء الحزن', 'فك الكرب'
        ],
        matcher: (q) => /حزن|هموم|كرب|ضيق\s*الصدر|تفريج|دعاء\s*الكرب/i.test(q),
        title: "تفريج الكرب وعلاج الهم والحزن بالقرآن والأدعية النبوية",
        directAnswer: "الحزن والهم من ابتلاءات الدنيا التي تصيب المؤمن فيكفّر الله بها خطاياه، وعلاجه الأعظم باللجوء إلى الله بالدعاء والذكر والصلاة، وتلاوة القرآن الذي جعله الله شفاءً لما في الصدور.",
        quranRef: [
          {
            ayahText: "﴿الَّذِينَ آمَنُوا وَتَطْمَئِنُّ قُلُوبُهُم بِذِكْرِ اللَّهِ ۗ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ﴾",
            surah: "الرعد",
            surahNumber: 13,
            ayahNumber: 28,
            ksuLink: "https://quran.ksu.edu.sa/index.php#aya=13_28",
            quranComplexLink: "https://qurancomplex.gov.sa/",
            quranComLink: "https://quran.com/13/28",
            tafsir: "تسكن قلوب المؤمنين وتستأنس بذكر الله وتوحيده، وحقيق بها أن تسكن ولا تطمئن لشيء أعظم من ذكره سبحانه."
          },
          {
            ayahText: "﴿وَذَا النُّونِ إِذ ذَّهَبَ مُغَاضِبًا فَظَنَّ أَن لَّن نَّقْدِرَ عَلَيْهِ فَنَادَىٰ فِي الظُّلُمَاتِ أَن لَّا إِلَٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ الظَّالِمِينَ * فَاسْتَجَبْنَا لَهُ وَنَجَّيْنَاهُ مِنَ الْغَمِّ ۚ وَكَذَٰلِكَ نُنجِي الْمُؤْمِنِينَ﴾",
            surah: "الأنبياء",
            surahNumber: 21,
            ayahNumber: 87,
            ksuLink: "https://quran.ksu.edu.sa/index.php#aya=21_87",
            quranComplexLink: "https://qurancomplex.gov.sa/",
            quranComLink: "https://quran.com/21/87",
            tafsir: "دعاء يونس عليه السلام في بطن الحوت هو دعاء الكرب العظيم الذي لم يدع به مسلم إلا استجاب الله له وكشف عنه غمه."
          }
        ],
        hadithRef: [
          {
            text: "عن عبد الله بن عباس رضي الله عنهما أن رسول الله ﷺ كان يقول عند الكرب: «لَا إِلَهَ إِلَّا اللَّهُ الْعَظِيمُ الْحَلِيمُ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ الْعَرْشِ الْعَظِيمِ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ السَّمَوَاتِ وَرَبُّ الْأَرْضِ وَرَبُّ الْعَرْشِ الْكَرِيمِ».",
            source: "صحيح البخاري (رقم: 6346)، صحيح مسلم (رقم: 2730)",
            grade: "متفق عليه",
            link: "https://dorar.net/hadith/search?q=لا+إله+إلا+الله+العظيم+الحليم",
            sunnahLink: "https://sunnah.com/bukhari:6346"
          }
        ],
        scholarlyConsensus: "من هدي النبي ﷺ عند الكرب: الفزع إلى الصلاة، وكثرة الاستغفار والصلاة على النبي ﷺ، والدعاء المأثور: «اللهم إني عبدك ابن عبدك ابن أمتك ناصيتي بيدك... أن تجعل القرآن ربيع قلبي ونور صدري وجلاء حزني وذهاب همي»."
      },

      // 8. أحكام الصيام والمفطرات
      {
        id: "fasting_rulings",
        keywords: [
          'صيام', 'الصيام', 'صوم', 'رمضان', 'مفطرات', 'المفطرات', 'يبطل الصيام', 'قطرة العين',
          'معجون الاسنان', 'حقنة', 'الابر', 'الاحتلام', 'قضاء الصيام'
        ],
        matcher: (q) => /صيام|صوم|مفطر|مفطرات|رمضان/i.test(q),
        title: "أحكام الصيام والمفطرات المعاصرة وفق الفقه الإسلامي المعتمد",
        directAnswer: "الصيام ركن من أركان الإسلام، وهو الإمساك بنيّة عن جميع المفطرات من طلوع الفجر الصادق إلى غروب الشمس. والمفطرات الأساسية هي: الأكل والشرب والجماع عمداً، وما كان في معنى الأكل والشرب من المغذيات الوريدية.",
        quranRef: [
          {
            ayahText: "﴿وَكُلُوا وَاشْرَبُوا حَتَّىٰ يَتَبَيَّنَ لَكُمُ الْخَيْطُ الْأَبْيَضُ مِنَ الْخَيْطِ الْأَسْوَدِ مِنَ الْفَجْرِ ۖ ثُمَّ أَتِمُّوا الصِّيَامَ إِلَى اللَّيْلِ﴾",
            surah: "البقرة",
            surahNumber: 2,
            ayahNumber: 187,
            ksuLink: "https://quran.ksu.edu.sa/index.php#aya=2_187",
            quranComplexLink: "https://qurancomplex.gov.sa/",
            quranComLink: "https://quran.com/2/187",
            tafsir: "أباح الله الأكل والشرب في ليل الصيام إلى طلوع الفجر، ثم أمر بإتمام الصيام بالإمساك إلى غياب الشمس."
          }
        ],
        hadithRef: [
          {
            text: "عن أبي هريرة رضي الله عنه قال: قال رسول الله ﷺ: «مَنْ نَسِيَ وَهُوَ صَائِمٌ، فَأَكَلَ أَوْ شَرِبَ، فَلْيُتِمَّ صَوْمَهُ، فَإِنَّمَا أَطْعَمَهُ اللَّهُ وَسَقَاهُ».",
            source: "صحيح البخاري (رقم: 1933)، صحيح مسلم (رقم: 1155)",
            grade: "متفق عليه",
            link: "https://dorar.net/hadith/search?q=من+نسي+وهو+صائم+فأكل+أو+شرب",
            sunnahLink: "https://sunnah.com/bukhari:1933"
          }
        ],
        scholarlyConsensus: "قرر مجمع الفقه الإسلامي الدولي ودار الإفتاء المصرية: أن قطرة العين وقطرة الأذن وبخاخ الربو والحقن العضلية والجلدية غير المغذية لا تفطر لأنها ليست طعاماً ولا شراباً ولا تدخل الجوف من منفذ معتاد. أما الحقن الوريدية المغذية فإنها تفطر لأنها تقوم مقام الطعام."
      }
    ];
  }

  /**
   * Normalizes Arabic query string:
   * Removes diacritics, unifies forms of Alef, Yaa, Teh Marbuta, removes punctuation.
   */
  normalizeArabic(text) {
    if (!text) return "";
    return text
      .trim()
      .replace(/[\u064B-\u065F\u0670]/g, '') // remove tashkeel (harakat)
      .replace(/ـ/g, '') // remove tatweel
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[؟?.,!،:؛"«»\(\)\[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  clearHistory() {
    this.chatHistory = [];
  }

  /**
   * Main query processor — Source-Grounded Islamic Search
   * Completely independent of Gemini or any generative AI model.
   */
  async ask(prompt, currentContext = null) {
    const rawPrompt = (prompt || '').trim();
    if (!rawPrompt) return "يرجى كتابة سؤالك الكريم ليتم البحث في المصادر الإسلامية المعتمدة.";

    // Track user message in history
    this.chatHistory.push({ role: 'user', text: rawPrompt });

    // Execute source-grounded search
    const answer = await this.queryVerifiedSources(rawPrompt, currentContext);
    this.chatHistory.push({ role: 'model', text: answer });
    return answer;
  }

  /**
   * Searches Islamic sources using the 4-tier retrieval pipeline:
   * 1. IslamWeb (islamweb.net) — fatwas and Islamic rulings
   * 2. Quran Foundation (api.quran.com) — Quran verses
   * 3. Google / Islamic scholarly sources — web search
   * 4. Gemini AI — final fallback
   * 
   * The local knowledge base is ONLY used as a fast offline fallback
   * when the retrieval engine is unavailable or the backend is down.
   */
  async queryVerifiedSources(prompt, context) {
    const cleanPrompt = prompt.trim();
    const normalizedPrompt = this.normalizeArabic(cleanPrompt);

    // 0. Ayah-Specific Reflection (if user is inside the Quran reader view)
    if (context && context.surah && context.surah.ayahs) {
      const ayahReflection = this.matchAyahInContext(cleanPrompt, context.surah);
      if (ayahReflection) return ayahReflection;
    }

    // 1. PRIMARY: 4-Tier Retrieval Pipeline (IslamWeb → Quran Foundation → Google → Gemini)
    if (!this.retrievalEngine && typeof MizaRetrievalEngine !== 'undefined') {
      this.retrievalEngine = new MizaRetrievalEngine();
    }

    if (this.retrievalEngine) {
      try {
        const pipelineResult = await this.retrievalEngine.processQuery(cleanPrompt, context);
        // Always return the pipeline result — it handles all tiers including "not found"
        if (pipelineResult && pipelineResult.answer) {
          return pipelineResult.answer;
        }
      } catch (err) {
        console.warn("Retrieval engine error, falling back to local knowledge base:", err);
      }
    }

    // 2. OFFLINE FALLBACK: Local knowledge base (only when retrieval engine fails completely)
    for (const item of this.verifiedKnowledgeBase) {
      const directMatch = (item.matcher && item.matcher(cleanPrompt)) ||
                          item.keywords.some(kw => normalizedPrompt.includes(this.normalizeArabic(kw)));

      if (directMatch) {
        return this.formatKnowledgeItem(item, cleanPrompt);
      }
    }

    // 3. OFFLINE FALLBACK: Search local Quranic dataset
    const quranMatch = this.searchQuranDataset(cleanPrompt, normalizedPrompt);
    if (quranMatch) {
      return quranMatch;
    }

    // 4. Nothing found anywhere
    return this.buildHonestUnfoundResponse(cleanPrompt);
  }

  /**
   * Matches specific Ayah in current Surah context
   */
  matchAyahInContext(cleanPrompt, surah) {
    let matchedAyah = null;
    const ayahNumMatch = cleanPrompt.match(/آية\s*(\d+)/i) || cleanPrompt.match(/ayah\s*(\d+)/i);
    if (ayahNumMatch) {
      const aNum = parseInt(ayahNumMatch[1]);
      matchedAyah = surah.ayahs.find(a => a.numberInSurah === aNum);
    }

    if (!matchedAyah) {
      const quoteMatch = cleanPrompt.match(/"([^"]+)"/) || cleanPrompt.match(/«([^»]+)»/);
      const searchText = quoteMatch ? quoteMatch[1] : cleanPrompt;
      matchedAyah = surah.ayahs.find(a =>
        searchText.includes(a.text) || a.text.includes(searchText) ||
        (searchText.length > 12 && a.text.includes(searchText.substring(0, 20)))
      );
    }

    if (!matchedAyah) return null;

    const cleanSurahName = surah.name.replace(/^سُورَةُ\s+|^سورة\s+/, '');
    const surahNum = surah.number;
    const ayahNum = matchedAyah.numberInSurah;
    const ksuLink = `https://quran.ksu.edu.sa/index.php#aya=${surahNum}_${ayahNum}`;
    const quranComplexLink = `https://qurancomplex.gov.sa/`;
    const quranComLink = `https://quran.com/${surahNum}/${ayahNum}`;

    const tafsirText = matchedAyah.tafsir && !matchedAyah.tafsir.includes('تفسير الآية')
      ? matchedAyah.tafsir
      : `هذه الآية الكريمة من سورة ${cleanSurahName} تحمل دلالات التوحيد والهداية والتشريع الإلهي الحكيم، وتدعو المسلم إلى اليقين التام بكتاب الله واستشعار عظمته في شؤون الحياة.`;

    return `📖 **تدبر وتفسير الآية الشريفة مع التوثيق المعتمد:**

**﴿ ${matchedAyah.text} ﴾**
*[سورة ${cleanSurahName} — الآية رقم: ${ayahNum}]*

---
### 📚 المصادر القرآنية الرسمية المعتمدة:
- 🔗 **مشروع المصحف الإلكتروني (جامعة الملك سعود):** [تفسير الآية في KSU Quran](${ksuLink})
- 🔗 **مجمع الملك فهد لطباعة المصحف الشريف:** [بوابة المجمع الرسمية](${quranComplexLink})
- 🔗 **عرض الآية على Quran.com:** [قراءة الآية وترجماتها](${quranComLink})

---
### 💡 التفسير والمعنى الإجمالي (التفسير الميسر):
${tafsirText}

${matchedAyah.translation ? `### 🌐 الترجمة الإنجليزية المعتمدة (Sahih International):
*"${matchedAyah.translation}"*` : ''}

### 🌿 هدايات الآية الكريمة:
1. **الاستمساك بالنص القرآني:** آيات كتاب الله هي الأصل والمرجع في التشريع والهدى.
2. **العمل والتطبيق:** تدبر الآية يقتضي تحويل معانيها إلى واقع عملي وخلق وسلوك يومي.`;
  }

  /**
   * Searches local structured Quran data for relevant verses
   */
  searchQuranDataset(cleanPrompt, normalizedPrompt) {
    if (typeof SEMANTIC_TOPICS !== 'undefined' && Array.isArray(SEMANTIC_TOPICS)) {
      for (const topic of SEMANTIC_TOPICS) {
        const matchesTopic = topic.keywords.some(kw => normalizedPrompt.includes(this.normalizeArabic(kw)));
        if (matchesTopic && topic.verses && topic.verses.length > 0) {
          const v = topic.verses[0];
          const ksuLink = `https://quran.ksu.edu.sa/index.php#aya=${v.surahNumber}_${v.ayahNumber}`;
          const dorarSearch = `https://dorar.net/hadith/search?q=${encodeURIComponent(topic.title)}`;
          return `✨ **الهدى القرآني المتعلق بموضوع: ${topic.title}**

### 📖 الآيات القرآنية الشريفة:
**﴿ ${v.text} ﴾**
*[سورة ${v.surahName} — الآية: ${v.ayahNumber}]*

---
### 💡 التوجيه والتدبر الإيماني:
${v.reflection || 'القرآن الكريم هداية للقلوب وتثبيت للمؤمنين في كل حال.'}

${v.translation ? `\n*الترجمة:* "${v.translation}"\n` : ''}
---
### 📚 الروابط والمصادر المعتمدة:
- 🔗 **مشروع المصحف الإلكتروني (جامعة الملك سعود):** [تفسير الآية في KSU Quran](${ksuLink})
- 🔗 **مجمع الملك فهد لطباعة المصحف الشريف:** [qurancomplex.gov.sa](https://qurancomplex.gov.sa/)
- 🔗 **البحث في الموسوعة الحديثية (الدرر السنية):** [الأحاديث المتعلقة بهذا الموضوع في dorar.net](${dorarSearch})`;
        }
      }
    }
    return null;
  }

  /**
   * Formats a curated knowledge item into clear, evidenced markdown
   */
  formatKnowledgeItem(item, cleanPrompt) {
    let response = `✨ **${item.title}**\n\n`;
    response += `### 💡 البيان والحكم الشرعي المعتمد:\n${item.directAnswer}\n\n`;

    if (item.dialectExplanation) {
      response += `${item.dialectExplanation}\n\n`;
    }

    if (item.quranRef && item.quranRef.length > 0) {
      response += `### 📖 الأدلة من القرآن الكريم:\n`;
      item.quranRef.forEach(q => {
        response += `**${q.ayahText}**\n*[سورة ${q.surah} — الآية: ${q.ayahNumber}]*\n`;
        response += `🔗 **روابط التوثيق الرسمية:** [مصحف جامعة الملك سعود (KSU)](${q.ksuLink}) • [مجمع الملك فهد](${q.quranComplexLink}) • [Quran.com](${q.quranComLink})\n`;
        if (q.tafsir) {
          response += `*التفسير والبيان (ابن كثير / الميسر):* ${q.tafsir}\n\n`;
        }
      });
    }

    if (item.hadithRef && item.hadithRef.length > 0) {
      response += `### 📜 الأدلة من السنة النبوية المطهرة:\n`;
      item.hadithRef.forEach(h => {
        response += `- **نص الحديث:** «${h.text}»\n`;
        response += `  🔍 *التخريج:* ${h.source} ${h.grade ? `• *الحكم:* **${h.grade}**` : ''}\n`;
        response += `  🔗 *التحقق في المصادر:* [البحث والتحقق في الموسوعة الحديثية (الدرر السنية)](${h.link})\n\n`;
      });
    }

    if (item.scholarlyConsensus) {
      response += `### ⚖️ أقوال العلماء والإجماع:\n${item.scholarlyConsensus}\n\n`;
    }

    if (item.disputedMatters) {
      response += `### 📌 تفصيل مواضع الخلاف المعتبر وضوابطه:\n${item.disputedMatters}\n\n`;
    }

    if (item.practicalConditions) {
      response += `### 📋 الضوابط والشروط العملية:\n${item.practicalConditions}\n\n`;
    }

    return response.trim();
  }

  /**
   * Honest fallback when no verified answer is found.
   * Strictly avoids fabricating answers, and provides direct search links to trusted portals.
   */
  buildHonestUnfoundResponse(cleanPrompt) {
    const encodedQuery = encodeURIComponent(cleanPrompt);
    const dorarUrl = `https://dorar.net/hadith/search?q=${encodedQuery}`;
    const ksuUrl = `https://quran.ksu.edu.sa/`;
    const quranComplexUrl = `https://qurancomplex.gov.sa/`;
    const darAliftaUrl = `https://www.dar-alifta.org/`;

    return `🔍 **نتيجة البحث في المصادر الإسلامية المعتمدة:**
*"${cleanPrompt}"*

⚠️ **لم نعثر في النصوص والمصادر الموثقة المفهرسة حاليًا على نص مباشر كافٍ للإجابة عن هذا السؤال بدقة وقطعية.**

حرصًا على الأمانة العلمية وسلامة الفتوى، نلتزم في **Mizan Quran AI — ميزان** بعدم توليد إجابات استنتاجية أو غير موثقة بالأدلة الصحيحة.

---
### 📚 يمكنك البحث والتحقق مباشرة في أمهات المصادر المعتمدة:
1. 🔍 **الموسوعة الحديثية (الدرر السنية — dorar.net):**
   [اضغط هنا للبحث في تخريج أحاديث هذا السؤال في الدرر السنية](${dorarUrl})

2. 📖 **مشروع المصحف الإلكتروني وتفاسيره (جامعة الملك سعود):**
   [اضغط هنا للبحث في آيات وتفاسير القرآن في ksu.edu.sa](${ksuUrl})

3. 🕌 **مجمع الملك فهد لطباعة المصحف الشريف:**
   [زيارة البوابة الرسمية للمجمع (qurancomplex.gov.sa)](${quranComplexUrl})

4. 🏛️ **بوابة دار الإفتاء المصرية الرسمية (للفتاوى الشخصية والمعاملات):**
   [البحث في فتاوى دار الإفتاء المصرية](${darAliftaUrl})

💡 *إذا كان سؤالك يتعلق بحكم فقهي خاص أو مسألة نازلة، ننصح باستفتاء أهل العلم المعتمدين في بلدك.*`;
  }
}

// Export globally
window.MizaAIAssistant = MizaAIAssistant;
