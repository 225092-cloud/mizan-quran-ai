/**
 * Miza: Quran AI - Semantic & Emotion-Based Thematic Search
 * Allows users to find verses by inner feelings, life situations, and themes.
 */

const SEMANTIC_TOPICS = [
  {
    id: "grief-solace",
    title: "عند الحزن وضيق الصدر والهم",
    titleEn: "Grief, Distress & Solace",
    category: "emotions",
    keywords: ["حزن", "ضيق", "هم", "كرب", "اكتئاب", "غم", "انكسار", "تعب"],
    icon: "🌧️",
    verses: [
      {
        surahNumber: 94,
        surahName: "الشرح",
        ayahNumber: 5,
        text: "فَإِنَّ مَعَ الْعُسْرِ يُسْرًا * إِنَّ مَعَ الْعُسْرِ يُسْرًا",
        translation: "For indeed, with hardship [will be] ease. Indeed, with hardship [will be] ease.",
        reflection: "بشارة ربانية مؤكدة أن دوام الحال من المحال، وأن فرج الله آتٍ لا محالة بعد كل ضيق."
      },
      {
        surahNumber: 93,
        surahName: "الضحى",
        ayahNumber: 3,
        text: "مَا وَدَّعَكَ رَبُّكَ وَمَا قَلَىٰ * وَلَلْآخِرَةُ خَيْرٌ لَّكَ مِنَ الْأُولَىٰ * وَلَسَوْفَ يُعْطِيكَ رَبُّكَ فَتَرْضَىٰ",
        translation: "Your Lord has not forsaken you, nor has He become displeased. And what is to come is better for you than what has passed.",
        reflection: "خطاب رباني ينبض بالرحمة والوداد؛ الله معك ولم يتخل عنك، ويخبئ لك عطاءً يُرضيك."
      },
      {
        surahNumber: 21,
        surahName: "الأنبياء",
        ayahNumber: 87,
        text: "لَّا إِلَٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ الظَّالِمِينَ * فَاسْتَجَبْنَا لَهُ وَنَجَّيْنَاهُ مِنَ الْغَمِّ ۚ وَكَذَٰلِكَ نُنجِي الْمُؤْمِنِينَ",
        translation: "There is no deity except You; exalted are You. Indeed, I have been of the wrongdoers. So We responded to him and saved him from the distress.",
        reflection: "دعاء ذي النون في ظلمات الحوت، وهو مفتاح النجاة لكل مؤمن مكروب في أي زمان ومكان."
      }
    ]
  },
  {
    id: "fear-peace",
    title: "عند الخوف والقلق وطلب السكينة",
    titleEn: "Anxiety, Fear & Peace of Heart",
    category: "emotions",
    keywords: ["خوف", "قلق", "توتر", "فزع", "سكينة", "أمان", "رعب"],
    icon: "🕊️",
    verses: [
      {
        surahNumber: 13,
        surahName: "الرعد",
        ayahNumber: 28,
        text: "الَّذِينَ آمَنُوا وَتَطْمَئِنُّ قُلُوبُهُم بِذِكْرِ اللَّهِ ۗ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ",
        translation: "Those who have believed and whose hearts are assured by the remembrance of Allah. Unquestionably, by the remembrance of Allah hearts are assured.",
        reflection: "الذكر هو غذاء الروح وبلسم اضطرابها، ومعه تسكن كل مخاوف النفس البشرية."
      },
      {
        surahNumber: 48,
        surahName: "الفتح",
        ayahNumber: 4,
        text: "هُوَ الَّذِي أَنزَلَ السَّكِينَةَ فِي قُلُوبِ الْمُؤْمِنِينَ لِيَزْدَادُوا إِيمَانًا مَّعَ إِيمَانِهِمْ",
        translation: "It is He who sent down tranquility into the hearts of the believers that they would increase in faith along with their [present] faith.",
        reflection: "السكينة جندٌ خفي من جنود الله يُنزله على قلوب عباده الصادقين في أحلك الظروف."
      },
      {
        surahNumber: 9,
        surahName: "التوبة",
        ayahNumber: 40,
        text: "إِذْ يَقُولُ لِصَاحِبِهِ لَا تَحْزَنْ إِنَّ اللَّهَ مَعَنَا ۖ فَأَنزَلَ اللَّهُ سَكِينَتَهُ عَلَيْهِ",
        translation: "When he said to his companion, 'Do not grieve; indeed Allah is with us.' And Allah sent down His tranquility upon him.",
        reflection: "كلمة الصدق واليقين في الغار؛ حين يكون الله معك فلا تبالِ بمن يقف ضدك."
      }
    ]
  },
  {
    id: "rizq-blessing",
    title: "لطلب الرزق وسعة العيش والبركة",
    titleEn: "Sustenance & Divine Provision",
    category: "needs",
    keywords: ["رزق", "مال", "بركة", "فقر", "دين", "ديون", "غنى", "عمل"],
    icon: "🌾",
    verses: [
      {
        surahNumber: 65,
        surahName: "الطلاق",
        ayahNumber: 2,
        text: "وَمَن يَتَّقِ اللَّهَ يَجْعَل لَّهُ مَخْرَجًا * وَيَرْزُقْهُ مِنْ حَيْثُ لَا يَحْتَسِبُ ۚ وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ",
        translation: "And whoever fears Allah - He will make for him a way out and will provide for him from where he does not expect. And whoever relies upon Allah - then He is sufficient for him.",
        reflection: "التقوى مفتاح الأبواب المغلقة، والتوكل سبب الكفاية التامة."
      },
      {
        surahNumber: 71,
        surahName: "نوح",
        ayahNumber: 10,
        text: "فَقُلْتُ اسْتَغْفِرُوا رَبَّكُمْ إِنَّهُ كَانَ غَفَّارًا * يُرْسِلِ السَّمَاءَ عَلَيْكُم مِّدْرَارًا * وَيُمْدِدْكُم بِأَمْوَالٍ وَبَنِينَ",
        translation: "Ask forgiveness of your Lord. Indeed, He is ever a Perpetual Forgiver. He will send [rain from] the sky upon you in [continuing] showers and give you increase in wealth and children.",
        reflection: "الاستغفار الصادق من أعظم أسباب الغيث وسعة الرزق وتيسير الذرية."
      },
      {
        surahNumber: 11,
        surahName: "هود",
        ayahNumber: 6,
        text: "وَمَا مِن دَابَّةٍ فِي الْأَرْضِ إِلَّا عَلَى اللَّهِ رِزْقُهَا وَيَعْلَمُ مُسْتَقَرَّهَا وَمُسْتَوْدَعَهَا ۚ كُلٌّ فِي كِتَابٍ مُّبِينٍ",
        translation: "And there is no creature on earth but that upon Allah is its provision, and He knows its place of dwelling and place of storage.",
        reflection: "اطمئن على مستقبلك ورزقك، فالإله الذي تكفل برزق النملة والطير لن ينساك."
      }
    ]
  },
  {
    id: "repentance-mercy",
    title: "التوبة وغفران الذنوب والأمل",
    titleEn: "Repentance, Hope & Divine Mercy",
    category: "needs",
    keywords: ["توبة", "مغفرة", "ذنب", "معصية", "ندم", "رحمة", "عفو"],
    icon: "💧",
    verses: [
      {
        surahNumber: 39,
        surahName: "الزمر",
        ayahNumber: 53,
        text: "قُلْ يَا عِبَادِيَ الَّذِينَ أَسْرَفُوا عَلَىٰ أَنفُسِهِمْ لَا تَقْنَطُوا مِن رَّحْمَةِ اللَّهِ ۚ إِنَّ اللَّهَ يَغْفِرُ الذُّنُوبَ جَمِيعًا ۚ إِنَّهُ هُوَ الْغَفُورُ الرَّحِيمُ",
        translation: "Say, 'O My servants who have transgressed against themselves, do not despair of the mercy of Allah. Indeed, Allah forgives all sins. Indeed, it is He who is the Forgiving, the Merciful.'",
        reflection: "أرجى آية في كتاب الله؛ ناداهم بلفظ التكريم ﴿يَا عِبَادِيَ﴾ رغم إسرافهم، وفتح لهم باب المغفرة على مصراعيه."
      },
      {
        surahNumber: 3,
        surahName: "آل عمران",
        ayahNumber: 135,
        text: "وَالَّذِينَ إِذَا فَعَلُوا فَاحِشَةً أَوْ ظَلَمُوا أَنفُسَهُمْ ذَكَرُوا اللَّهَ فَاسْتَغْفَرُوا لِذُنُوبِهِمْ وَمَن يَغْفِرُ الذُّنُوبَ إِلَّا اللَّهُ",
        translation: "And those who, when they commit an immorality or wrong themselves, remember Allah and seek forgiveness for their sins - and who can forgive sins except Allah?",
        reflection: "المؤمن ليس معصوماً، ولكن ميزته أنه سريع الرجوع والأوبة إلى مولاه إذا زلّت قدمه."
      }
    ]
  },
  {
    id: "parents-family",
    title: "بر الوالدين وصلاح الأسرة والذرية",
    titleEn: "Parents, Family & Righteous Offspring",
    category: "morals",
    keywords: ["والدين", "أمي", "أبي", "أم", "أب", "ذرية", "أبناء", "زوج", "زوجة", "أسرة"],
    icon: "🏡",
    verses: [
      {
        surahNumber: 17,
        surahName: "الإسراء",
        ayahNumber: 23,
        text: "وَقَضَىٰ رَبُّكَ أَلَّا تَعْبُدُوا إِلَّا إِيَّاهُ وَبِالْوَالِدَيْنِ إِحْسَانًا ۚ إِمَّا يَبْلُغَنَّ عِندَكَ الْكِبَرَ أَحَدُهُمَا أَوْ كِلَاهُمَا فَلَا تَقُل لَّهُمَا أُفٍّ وَلَا تَنْهَرْهُمَا وَقُل لَّهُمَا قَوْلًا كَرِيمًا",
        translation: "And your Lord has decreed that you not worship except Him, and to parents, good treatment. Whether one or both of them reach old age [while] with you, say not to them [so much as], 'uff,' and do not repel them but speak to them a noble word.",
        reflection: "قرن الله حقه بالتوحيد بحق الوالدين في الإحسان، ونهى حتى عن أدنى تذمر ﴿أُفٍّ﴾."
      },
      {
        surahNumber: 25,
        surahName: "الفرقان",
        ayahNumber: 74,
        text: "وَالَّذِينَ يَقُولُونَ رَبَّنَا هَبْ لَنَا مِنْ أَزْوَاجِنَا وَذُرِّيَّاتِنَا قُرَّةَ أَعْيُنٍ وَاجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا",
        translation: "And those who say, 'Our Lord, grant us from among our wives and offspring comfort to our eyes and make us an example for the righteous.'",
        reflection: "دعاء عباد الرحمن؛ لا يطلبون ذرية لمجرد الزينة، بل لتكون قرة عين في الطاعة وإمامة في التقوى."
      }
    ]
  },
  {
    id: "justice-ethics",
    title: "العدل ومكارم الأخلاق وحفظ اللسان",
    titleEn: "Justice, Ethics & Pure Speech",
    category: "morals",
    keywords: ["عدل", "أخلاق", "لسان", "غيبة", "كذب", "إحسان", "ظلم", "عفو"],
    icon: "⚖️",
    verses: [
      {
        surahNumber: 16,
        surahName: "النحل",
        ayahNumber: 90,
        text: "إِنَّ اللَّهَ يَأْمُرُ بِالْعَدْلِ وَالْإِحْسَانِ وَإِيتَاءِ ذِي الْقُرْبَىٰ وَيَنْهَىٰ عَنِ الْفَحْشَاءِ وَالْمُنكَرِ وَالْبَغْيِ ۚ يَعِظُكُمْ لَعَلَّكُمْ تَذَكَّرُونَ",
        translation: "Indeed, Allah orders justice and good conduct and giving [help] to relatives and forbids immorality and bad conduct and oppression. He admonishes you that perhaps you will be reminded.",
        reflection: "آية جامعة لجميع أصول الفضائل والعدل ومحاسن الشريعة الإسلامية."
      },
      {
        surahNumber: 49,
        surahName: "الحجرات",
        ayahNumber: 12,
        text: "يَا أَيُّهَا الَّذِينَ آمَنُوا اجْتَنِبُوا كَثِيرًا مِّنَ الظَّنِّ إِنَّ بَعْضَ الظَّنِّ إِثْمٌ ۖ وَلَا تَجَسَّسُوا وَلَا يَغْتَب بَّعضُكُم بَعْضًا",
        translation: "O you who have believed, avoid much [negative] assumption. Indeed, some assumption is sin. And do not spy or backbite each other.",
        reflection: "دستور أخلاقي يحفظ كرامة المجتمع الإنساني وأعراض الناس من الشكوك والنميمة."
      }
    ]
  }
];

class MizaSemanticSearch {
  static search(query) {
    if (!query || query.trim() === "") return [];

    const normalizedQuery = query.trim().toLowerCase();
    const results = [];

    // Check thematic topics
    for (const topic of SEMANTIC_TOPICS) {
      const matchKeyword = topic.keywords.some(kw => normalizedQuery.includes(kw) || kw.includes(normalizedQuery));
      const matchTitle = topic.title.includes(normalizedQuery);
      
      if (matchKeyword || matchTitle) {
        results.push(topic);
      }
    }

    return results;
  }

  static getAllTopics() {
    return SEMANTIC_TOPICS;
  }
}

window.MizaSemanticSearch = MizaSemanticSearch;
