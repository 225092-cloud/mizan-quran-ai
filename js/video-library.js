/**
 * Mizan: Quran AI — Verified Islamic Educational Video Library & Discovery Engine
 *
 * Strict Content & Quality Rules:
 * 1. ONLY genuine Islamic educational & reminder videos (no songs, music, nasheeds, gaming, comedy, movies, or 404s).
 * 2. Strict duration: MUST be > 0 and <= 180 seconds (3 minutes max for Fajr wake-up flow).
 * 3. Every video MUST have a verified transcript/educational source and 5 transcript-grounded questions
 *    with supporting transcript excerpts & timestamps.
 * 4. Preserves the 200-video target collection and 250-day non-repeating rotation cycle.
 * 5. Never pads missing slots with invalid/music videos; reports any shortfall honestly.
 */

const REJECTED_VIDEO_CONTENT_PATTERNS = [
  /\b(song|songs|music|lofi|hip\s*hop|rap|remix|official\s*video|m\/v|lyrics|karaoke|soundtrack|beats|dj)\b/i,
  /\b(nasheed|anasheed|vocals?\s*only|acapella)\b/i,
  /\b(gaming|gameplay|movie|film|comedy|prank|vlog|meme|rickroll|gangnam|despacito|trailer|fireplace)\b/i,
  /(أغنية|أغاني|موسيقى|نشيد|أناشيد|ريمكس|فيلم|مسلسل|كوميدي|ألعاب|مقالب|طرب|مهرجان)/i
];

const ISLAMIC_EDUCATIONAL_TOPIC_PATTERNS = [
  /\b(allah|prophet|muhammad|quran|sunnah|hadith|fajr|prayer|salah|ramadan|taqwa|iman|faith|islamic|muslim|tafsir|seerah|companions|repentance|patience|gratitude|hereafter|paradise|hellfire|dhikr|supplication|dua|charity|zakah|fasting|family|brotherhood|masjid|mosque)\b/i,
  /(الله|الرسول|النبي|محمد|القرآن|السنة|الحديث|الفجر|الصلاة|رمضان|التقوى|الإيمان|تفسير|السيرة|الصحابة|التوبة|الصبر|الشكر|الآخرة|الجنة|الذكر|الدعاء|الصدقة|الزكاة|الصيام|بر الوالدين|الأخلاق|الأسرة)/i
];

class MizaVideoLibrary {
  constructor(config = {}) {
    this.storageKey = 'miza_video_viewing_history';
    this.customPoolKey = 'miza_discovered_videos_pool';
    this.targetCollectionSize = 200;
    this.rotationCycleDays = 250;
    this.maxDurationSeconds = config.maxDurationSeconds || 180;
    this.serverBaseUrl = config.serverBaseUrl || 'http://localhost:3000';

    this.lastAuditReport = null;

    // 100%-Verified Islamic Educational Videos (YouTube oEmbed 200 OK, duration <= 180s,
    // real transcripts from Yaqeen Institute, and 5 transcript-grounded questions each).
    this.verifiedVideos = [
      {
        id: 'yaqeen_33140',
        title: 'الأخوة والتناصح في رمضان والاستعداد لصلاة الفجر',
        englishTitle: 'Brotherhood in Ramadan | Iman Cave',
        category: 'أخلاق وعبادات',
        publisher: 'Yaqeen Institute for Islamic Research',
        sourceUrl: 'https://yaqeeninstitute.org/watch/series/iman-cave/brotherhood-in-ramadan-iman-cave',
        embedUrl: 'https://www.youtube-nocookie.com/embed/h_Y9TSLSEsY?autoplay=1&enablejsapi=1&rel=0',
        durationSeconds: 176,
        transcriptSource: 'https://yaqeeninstitute.org/watch/series/iman-cave/brotherhood-in-ramadan-iman-cave',
        transcriptText: "So much food and no fitness? Who's holding you accountable this Ramadan? Ramadan presents a huge opportunity to establish and maintain and strengthen the community, particularly with brothers. Brothers, it's important for us to get together in this beautiful month of Ramadan, to where we can worship Allah together and receive the reward together. One of the things that we can do is practicing this iftar together, such as on weekends. Outside of having it with your family, you have it with the brothers. Or you invite each other over each other's houses and have iftar together, to where you give the person the opportunity to receive the reward of allowing that person to break their fast on some food that you have presented. Coming together for the sake of Allah is beautiful and insha'Allah it will make us from among those that are under the shade of the throne of Allah on the day when there is no shade. Secondly, to hold each other accountable. As brothers, as men, it's important that we hold each other accountable in order to be that bunyan al-marsus, that strong unified structure. And we only become strong when we help each other out for the sake of Allah. This will require to suppress and withhold and hopefully eradicate our ego. To eradicate some soft narcissism that may be present within ourselves. It does not mean that we don't want to compete. Allah says, but that competition is for the sake of Allah. So when I hold you accountable, my dear brother, I want you to be better for Allah. I want you to be better to help make me better. And that's the process. Ramadan presents that huge opportunity when we make iftar together, when we work out together, which leads me to the third point. You guys got to start getting in the gym. At least some kind of movement, whether it's after taraweeh or before fajr. Have a competition. Compete against each other. Who can do 50 push-ups before suhoor? Who can do 50 push-ups after iftar or after taraweeh? Who can run a couple of miles with me? Brothers hold each other accountable. Hold each other accountable and don't get offended when someone calls you out. We see this clearly with the companions of the Prophet Muhammad (ﷺ). When we hold each other accountable. And this is how we maintain the strong brotherhood amongst ourselves to where when we say, inni minal muslimeen, the verily I am amongst the Muslims, they understand that the Muslim is a strong, unified, dedicated, dignified, honorable worshipper of Allah Subhanahu Wa Ta'ala.",
        questions: [
          {
            question: 'ما الفرصة العظيمة التي يتيحها شهر رمضان للمسلمين كما ورد في الفيديو؟',
            options: [
              'تأسيس وتقوية روابط المجتمع والأخوة في الله والعبادة الجماعية',
              'التفرغ للراحة والنوم طوال النهار فقط',
              'تأجيل اللقاءات الاجتماعية إلى ما بعد العيد',
              'الانعزال التام عن الإخوة والأصحاب'
            ],
            correctIndex: 0,
            timestamp: '00:16 - 00:39',
            transcriptExcerpt: 'Ramadan presents a huge opportunity to establish and maintain and strengthen the community, particularly with brothers.',
            explanation: 'أكد المتحدث في الدقيقة 00:16 أن رمضان فرصة عظيمة لتقوية المجتمع وروابط الأخوة وعبادة الله معاً.'
          },
          {
            question: 'ما الثواب الذي ذكره المتحدث عند دعوة الإخوة للإفطار معاً لوجه الله؟',
            options: [
              'نيل أجر تفطير الصائم والاجتماع في الله المؤهل للاستظلال بظل عرش الله يوم لا ظل إلا ظله',
              'الحصول على مديح الناس في الحي فقط',
              'توفير المال وعدم الإنفاق',
              'إسقاط صلاة التراويح عن المضيف'
            ],
            correctIndex: 0,
            timestamp: '00:39 - 01:02',
            transcriptExcerpt: "to receive the reward of allowing that person to break their fast on some food that you have presented. Coming together for the sake of Allah is beautiful and insha'Allah it will make us from among those that are under the shade of the throne of Allah on the day when there is no shade.",
            explanation: 'نص الفيديو (00:39-01:02) على أجر تفطير الصائم والاجتماع في الله الذي يرجى به الاستظلال بظل عرش الله يوم لا ظل إلا ظله.'
          },
          {
            question: 'ما المطلب الثاني الذي شدد عليه الفيديو لبناء «البنيان المرصوص»؟',
            options: [
              'محاسبة الإخوة لبعضهم البعض والتغلب على الأنا والغرور في سبيل الله',
              'مجاملة الأخطاء وعدم تنبيه الأخ المخطئ',
              'التنافس على المظاهر الدنيوية فقط',
              'تجنب تقديم النصيحة للآخرين'
            ],
            correctIndex: 0,
            timestamp: '01:02 - 01:36',
            transcriptExcerpt: "Secondly, to hold each other accountable. As brothers, as men, it's important that we hold each other accountable in order to be that bunyan al-marsus, that strong unified structure... This will require to suppress and withhold and hopefully eradicate our ego.",
            explanation: 'ذكر المتحدث (01:02-01:36) أن القوة كالبنيان المرصوص تتطلب التناصح والمحاسبة المتبادلة والتجرد من الأنا.'
          },
          {
            question: 'ما النقطة الثالثة التي أوصى بها المتحدث في الفيديو؟',
            options: [
              'الحركة البدنية والرياضة والتنافس فيها بعد التراويح أو قبل الفجر والسحور',
              'الجلوس دون حركة بعد الإفطار مباشرة',
              'ترك السحور والرياضة معاً',
              'السهر في اللعب حتى الظهر'
            ],
            correctIndex: 0,
            timestamp: '01:58 - 02:11',
            transcriptExcerpt: "which leads me to the third point. You guys got to start getting in the gym. At least some kind of movement, whether it's after taraweeh or before fajr.",
            explanation: 'أوصى المتحدث (01:58-02:11) بممارسة الرياضة والحركة البدنية سواء بعد التراويح أو قبل الفجر والسحور.'
          },
          {
            question: 'بمَن استشهد المتحدث كمثال عملي على المحاسبة والتناصح بين الإخوة؟',
            options: [
              'صحابة النبي محمد ﷺ',
              'فلاسفة اليونان القدماء',
              'ملوك الفرس والروم',
              'التجار المعاصرين فقط'
            ],
            correctIndex: 0,
            timestamp: '02:24 - 02:35',
            transcriptExcerpt: 'We see this clearly with the companions of the Prophet Muhammad (ﷺ). When we hold each other accountable.',
            explanation: 'استشهد المتحدث (02:24-02:35) بسيرة صحابة النبي محمد ﷺ في تناصحهم ومحاسبة بعضهم البعض.'
          }
        ]
      },
      {
        id: 'yaqeen_33031',
        title: 'قيادة الأسرة في رمضان والتقارب على القرآن والسنة',
        englishTitle: 'Lead Your Family this Ramadan | Iman Cave',
        category: 'الأسرة والقرآن',
        publisher: 'Yaqeen Institute for Islamic Research',
        sourceUrl: 'https://yaqeeninstitute.org/watch/series/iman-cave/lead-your-family-this-ramadan-iman-cave',
        embedUrl: 'https://www.youtube-nocookie.com/embed/6w4dOb5k3NM?autoplay=1&enablejsapi=1&rel=0',
        durationSeconds: 144,
        transcriptSource: 'https://yaqeeninstitute.org/watch/series/iman-cave/lead-your-family-this-ramadan-iman-cave',
        transcriptText: "As a husband and as a father, as a leader of the household, it's important to know that this month of Ramadan, things are going to change up. But that shouldn't be a deterrent from you in trying to be your best. Firstly, it's important to know that this change may be difficult, but the difficulty will go away when you trust in Allah and know that He is the source of ease. Allahumma la sahla illa ma ja'altahu sahlan. O Allah, there is no ease except that which You have made easy. Trusting in Allah to turn that hardship to ease is the first thing that we should understand. The second thing is that we should, as men, as husbands, as fathers, make the effort to gather our families together. As they say, a family that prays together, stays together. To establish each other for suhoor and/or iftar as well. Sitting together intentionally as a family to have our morning breakfast or to break our fast together. And also to sit together with the knowledge. The knowledge. To sit together between iftar and taraweeh. Between Maghrib and Isha. To make it a point to where we will come together, phones in another room, we read the Book of Allah Subhanahu wa Ta'ala together. We either read a page, each person reads a page or a half a page and we talk and understand through the tafasir what these verses may mean or we read a hadith of the Prophet (ﷺ) coming in tune with the nusus, with the texts of Islam, the Quran and the Sunnah. But as a family and learning about each other in this blessed, blessed month. Thirdly, it's important to know that as the father, as the husband, your children may make mistakes. You may make mistakes. And to accept each other on those mistakes. But know that the general premise is that we are a family that strives. We are a family through our mistakes. We ask forgiveness from Allah Subhanahu wa Ta'ala and ask forgiveness from each other. And that is how through this process of becoming the unit of strength and becoming the unit of family members that want to benefit and transform this Ramadan using these three aspects, insha'Allah, will allow this Ramadan to be a transformative, fruitful one, insha'Allah.",
        questions: [
          {
            question: 'ما الخطوة الأولى التي ذكرها المتحدث للتغلب على صعوبة تغير الروتين؟',
            options: [
              'التوكل على الله واليقين بأنه مصدر التيسير مع دعاء: اللهم لا سهل إلا ما جعلته سهلاً',
              'الاستسلام للصعوبة وترك الاجتهاد',
              'الاعتماد على الجهد البشري وحده دون دعاء',
              'السفر طوال الشهر'
            ],
            correctIndex: 0,
            timestamp: '00:15 - 00:38',
            transcriptExcerpt: "Firstly, it's important to know that this change may be difficult, but the difficulty will go away when you trust in Allah and know that He is the source of ease. Allahumma la sahla illa ma ja'altahu sahlan.",
            explanation: 'أوضح المتحدث (00:15-00:38) أن التوكل على الله والدعاء بتيسير الأمور هو الأساس الأول.'
          },
          {
            question: 'ما الاجتماع الأسري الأول الذي حثّ عليه المتحدث في النقطة الثانية؟',
            options: [
              'الجلوس معاً كأسرة على السحور والإفطار والصلاة معاً',
              'تناول كل فرد طعامه منفرداً في غرفته',
              'الاقتصار على الطعام خارج المنزل',
              'عدم الاجتماع إلا في نهاية الأسبوع'
            ],
            correctIndex: 0,
            timestamp: '00:38 - 01:03',
            transcriptExcerpt: 'As they say, a family that prays together, stays together. To establish each other for suhoor and/or iftar as well. Sitting together intentionally as a family to have our morning breakfast or to break our fast together.',
            explanation: 'أكد الفيديو (00:38-01:03) على تعمد اجتماع الأسرة على السحور والإفطار والصلاة.'
          },
          {
            question: 'ما الوقت والضابط الذي اقترحه المتحدث لجلسة العلم العائلية؟',
            options: [
              'بين المغرب والعشاء (بين الإفطار والتراويح) مع وضع الهواتف في غرفة أخرى',
              'أثناء مشاهدة التلفاز والهواتف في اليد',
              'بعد منتصف الليل بساعتين',
              'في وقت العمل الرسمي فقط'
            ],
            correctIndex: 0,
            timestamp: '01:03 - 01:16',
            transcriptExcerpt: 'To sit together between iftar and taraweeh. Between Maghrib and Isha. To make it a point to where we will come together, phones in another room, we read the Book of Allah Subhanahu wa Ta\'ala together.',
            explanation: 'حدد المتحدث (01:03-01:16) وقت ما بين المغرب والعشاء مع إبعاد الهواتف في غرفة أخرى.'
          },
          {
            question: 'كيف اقترح المتحدث أن تتدارس الأسرة النصوص الشرعية في تلك الجلسة؟',
            options: [
              'قراءة كل فرد صفحة أو نصف صفحة من القرآن وفهمها من التفاسير أو قراءة حديث نبوي',
              'الاكتفاء بسماع الأخبار اليومية',
              'حفظ قصائد شعرية فقط',
              'القراءة الصامتة دون نقاش أو فهم'
            ],
            correctIndex: 0,
            timestamp: '01:16 - 01:28',
            transcriptExcerpt: 'We either read a page, each person reads a page or a half a page and we talk and understand through the tafasir what these verses may mean or we read a hadith of the Prophet (ﷺ)',
            explanation: 'اقترح الفيديو (01:16-01:28) قراءة صفحة أو نصف صفحة مع تدبر التفسير أو قراءة حديث نبوي.'
          },
          {
            question: 'كيف أوصى المتحدث بالتعامل مع أخطاء الأبناء أو الوالدين في النقطة الثالثة؟',
            options: [
              'تقبّل بعضنا البعض على الأخطاء مع الاستغفار من الله وطلب المسامحة من بعضنا',
              'القطيعة والغضب الدائم عند أي خطأ',
              'ادعاء الكمال وعدم الاعتذار أبداً',
              'تجاهل التوبة والاستغفار'
            ],
            correctIndex: 0,
            timestamp: '01:41 - 02:05',
            transcriptExcerpt: 'your children may make mistakes. You may make mistakes. And to accept each other on those mistakes... We ask forgiveness from Allah Subhanahu wa Ta\'ala and ask forgiveness from each other.',
            explanation: 'بيّن المتحدث (01:41-02:05) أن الأسرة الساعية للخير تقبل الخطأ وتستغفر الله وتعتذر لبعضها.'
          }
        ]
      },
      {
        id: 'yaqeen_32149',
        title: 'الاعتزاز بالهوية الإسلامية وطلب رضا الله لا رضا الناس',
        englishTitle: 'Should Muslims Celebrate Halloween? | Explained',
        category: 'العقيدة والهوية',
        publisher: 'Yaqeen Institute for Islamic Research',
        sourceUrl: 'https://yaqeeninstitute.org/watch/series/explained/should-muslims-celebrate-halloween-explained',
        embedUrl: 'https://www.youtube-nocookie.com/embed/sj8OxMDjb1w?autoplay=1&enablejsapi=1&rel=0',
        durationSeconds: 169,
        transcriptSource: 'https://yaqeeninstitute.org/watch/series/explained/should-muslims-celebrate-halloween-explained',
        transcriptText: "Halloween is coming up and I want you to ask yourself one simple question. Do you have enough self-respect to be different? Do you have enough self-respect to stick out? Do you have enough love for Allah's deen to not care if you look like everybody else and you do what everybody else does? Are you comfortable with being different? Because there's a bigger problem at play if you think that you just have to let your kids celebrate Halloween just because they want to fit in, just because that's what everybody else is doing, just because they're going to have some sort of uncomfortable conversations in school if they don't do that. That entire mentality, that entire attitude that you're teaching your children is an attitude that's going to absolutely obliterate their Islam. And that is a bigger deal than whether this particular holiday is permissible, that particular holiday or any sort of particular individual remembrance. The attitude that you give them of loving and cherishing and leaning into being different, that being proud to follow Allah's deen and being content with what Allah's deen gave us to get away from the inferiority complex or the mentality that we just have to be like everybody else and be accepted and be likable. That's really what success is. That's not what success is. Allah doesn't tell us anywhere in the Quran that success is in being liked by other people or being accepted by other people. Allah says the opposite, that if you don't uphold this deen, if you don't protect this deen, if you don't take it as a banner and as a torch and carry it forth and bring it to the people and show them the beauty of it, Allah will replace you. Allah will replace you with other people that love Him and He loves them. And one of the characteristics that Allah mentions, وَلَا يَخَافُونَ لَوْمَةَ لَائِمٍ And they don't even care if they're blamed. They don't even care if people make fun of them. They don't even care if people want to laugh and say, oh, this guy's weird or look at all the things that he does. Who cares? Are you after the approval of the people or are you after the approval of Allah? And that's really what it comes down to when it comes to Halloween or Valentine's Day or any of these other celebrations. It's a symptom of a much larger disease and that larger disease is trying to find the approval of other people that don't love you anyway for your deen. Don't concern yourself with the love of the people. Concern yourself with the love of Allah. You know, the scholars, they say that taqwa, having piety and conscientiousness and having concern and awareness of Allah Subhanahu wa Ta'ala is like walking on eggshells. It's like wiqaya. It's like walking through a thorny field. It's something where you are going to walk very carefully because you're concerned about what your Lord thinks about you. Now, tell me, letting your kids celebrate Halloween, is that demonstrating an attitude where you care what your Lord thinks about you? Or is it rather demonstrating an attitude where you care what your neighbor thinks about you? Whether you care what your boss thinks about you? Answer that question for yourself and stay away from Halloween.",
        questions: [
          {
            question: 'ما السؤال المحوري الذي افتتح به المتحدث رسالته في هذا الفيديو؟',
            options: [
              'هل لديك ما يكفي من احترام الذات وحب دين الله لتكون مختلفاً ولا تقلد الجميع؟',
              'كيف تشتري أفضل أزياء الاحتفالات؟',
              'متى بدأ هذا العيد في التاريخ الأوروبي القديم؟',
              'كيف تزيد عدد المتابعين على مواقع التواصل؟'
            ],
            correctIndex: 0,
            timestamp: '00:00 - 00:12',
            transcriptExcerpt: "Do you have enough self-respect to be different? Do you have enough self-respect to stick out? Do you have enough love for Allah's deen to not care if you look like everybody else",
            explanation: 'افتتح المتحدث الفيديو (00:00-00:12) بسؤال المسلم عن اعتزازه بدينه واستعداده للتميز وعدم الذوبان.'
          },
          {
            question: 'ما المشكلة الكبرى التي حذّر منها المتحدث عند تعليم الأبناء تقليد الآخرين لمجرد الاندماج؟',
            options: [
              'غرس عقلية التبعية وعقدة النقص التي تهدم التمسك بالإسلام',
              'ارتفاع التكلفة المادية للحلوى فقط',
              'التأخر عن الواجبات المدرسية يوماً واحداً',
              'عدم وجود أصدقاء في الفصل'
            ],
            correctIndex: 0,
            timestamp: '00:26 - 01:05',
            transcriptExcerpt: "That entire mentality, that entire attitude that you're teaching your children is an attitude that's going to absolutely obliterate their Islam... to get away from the inferiority complex or the mentality that we just have to be like everybody else",
            explanation: 'حذّر المتحدث (00:26-01:05) من أن تعليم الأبناء مسايرة الجميع خوفاً من الاختلاف يهدم هويتهم الإسلامية.'
          },
          {
            question: 'ما الآية القرآنية والوصف الذي استشهد به المتحدث لمن يثبتون على دين الله؟',
            options: [
              'قوم يحبهم الله ويحبونه «ولا يخافون لومة لائم»',
              'قوم يبحثون عن رضا الناس وإعجابهم دائماً',
              'قوم يعتزلون الدعوة ويكتمون دينهم',
              'قوم يوافقون كل عادات المجتمع بلا تمييز'
            ],
            correctIndex: 0,
            timestamp: '01:18 - 01:45',
            transcriptExcerpt: 'Allah will replace you with other people that love Him and He loves them. And one of the characteristics that Allah mentions, وَلَا يَخَافُونَ لَوْمَةَ لَائِمٍ',
            explanation: 'استشهد المتحدث (01:18-01:45) بصفة المؤمنين الثابتين في القرآن: وَلَا يَخَافُونَ لَوْمَةَ لَائِمٍ.'
          },
          {
            question: 'كيف شبّه العلماء «التقوى» والورع كما نقله المتحدث في الفيديو؟',
            options: [
              'كالمشي بحذر شديد في حقل مليء بالأشواك (الوقاية)',
              'كالنوم العميق دون حذر',
              'كالسباق السريع بلا نظر إلى الطريق',
              'كالحديث المستمر مع الجيران'
            ],
            correctIndex: 0,
            timestamp: '02:00 - 02:14',
            transcriptExcerpt: "the scholars, they say that taqwa, having piety and conscientiousness and having concern and awareness of Allah Subhanahu wa Ta'ala is like walking on eggshells. It's like wiqaya. It's like walking through a thorny field.",
            explanation: 'نقل المتحدث (02:00-02:14) تشبيه العلماء للتقوى بالسير الحذر في حقل شائك مخافة ما يغضب الله.'
          },
          {
            question: 'ما المقارنة الحاسمة التي ختم بها المتحدث الفيديو؟',
            options: [
              'هل تهتم بما يراه ربك فيك أم بما يراه جارك ومديرك في العمل؟',
              'هل تفضل العمل الصباحي أم المسائي؟',
              'هل تحب السفر أم الإقامة؟',
              'هل تفضل المدارس الخاصة أم الحكومية؟'
            ],
            correctIndex: 0,
            timestamp: '02:14 - 02:49',
            transcriptExcerpt: 'is that demonstrating an attitude where you care what your Lord thinks about you? Or is it rather demonstrating an attitude where you care what your neighbor thinks about you? Whether you care what your boss thinks about you?',
            explanation: 'ختم المتحدث (02:14-02:49) بمطالبة المسلم بتقديم نظر الله ورضاه على نظر الجار والمدير.'
          }
        ]
      }
    ];
  }

  /**
   * Extracts a YouTube video ID from an embed or watch URL
   */
  extractYouTubeId(url) {
    if (!url) return null;
    const m = url.match(/(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  /**
   * Strict validation of a video record:
   * - Rejects songs, music, nasheeds, gaming, comedy, movies, trailers, memes
   * - Enforces duration > 0 && <= maxDurationSeconds (180s)
   * - Requires Islamic educational topic
   * - Requires actual transcriptText (>= 200 chars) + transcriptSource
   * - Requires 5 questions where every correct answer is grounded in a transcriptExcerpt present in transcriptText
   */
  validateVideo(video) {
    const reasons = [];
    if (!video || !video.id || !video.title) {
      return { valid: false, reasons: ['missing_required_metadata'] };
    }

    // 1. Reject music / songs / nasheeds / entertainment
    const textToScan = `${video.title} ${video.englishTitle || ''} ${video.publisher || ''} ${video.description || ''}`;
    for (const rx of REJECTED_VIDEO_CONTENT_PATTERNS) {
      if (rx.test(textToScan)) {
        reasons.push('rejected_music_or_entertainment_content');
        break;
      }
    }

    // 2. Duration check
    if (typeof video.durationSeconds !== 'number' || video.durationSeconds <= 0 || video.durationSeconds > this.maxDurationSeconds) {
      reasons.push(`invalid_duration_${video.durationSeconds || 0}s`);
    }

    // 3. Publisher & Islamic educational topic check
    if (!video.publisher) {
      reasons.push('missing_publisher');
    }
    const topicCombined = `${textToScan} ${(video.transcriptText || '').slice(0, 600)}`;
    if (!ISLAMIC_EDUCATIONAL_TOPIC_PATTERNS.some(rx => rx.test(topicCombined))) {
      reasons.push('not_islamic_educational_topic');
    }

    // 4. Transcript verification
    if (!video.transcriptText || video.transcriptText.trim().length < 200 || !video.transcriptSource) {
      reasons.push('missing_verified_transcript');
    }

    // 5. Five transcript-grounded questions
    if (!Array.isArray(video.questions) || video.questions.length !== 5) {
      reasons.push('missing_5_quiz_questions');
    } else if (video.transcriptText) {
      const normTranscript = video.transcriptText.toLowerCase().replace(/\s+/g, ' ');
      const allGrounded = video.questions.every(q => {
        if (!q.transcriptExcerpt || q.transcriptExcerpt.trim().length < 20) return false;
        // Check that key snippet (ignoring "..." ellipsis) appears in the transcript
        const firstChunk = q.transcriptExcerpt.split('...')[0].trim().toLowerCase().replace(/\s+/g, ' ');
        return firstChunk.length >= 15 && normTranscript.includes(firstChunk.slice(0, 40));
      });
      if (!allGrounded) {
        reasons.push('quiz_not_grounded_in_transcript');
      }
    }

    return { valid: reasons.length === 0, reasons };
  }

  getViewingHistory() {
    try {
      if (typeof localStorage === 'undefined') return [];
      const data = localStorage.getItem(this.storageKey);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.warn('Could not read video viewing history:', e);
      return [];
    }
  }

  recordVideoCompletion(videoId, quizScore) {
    const history = this.getViewingHistory();
    const existingIndex = history.findIndex(h => h.videoId === videoId);
    const record = {
      videoId,
      timestamp: Date.now(),
      quizScore,
      completedDate: new Date().toISOString()
    };

    if (existingIndex >= 0) {
      history[existingIndex] = record;
    } else {
      history.push(record);
    }

    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.storageKey, JSON.stringify(history));
      }
    } catch (e) {
      console.warn('Could not save video viewing history:', e);
    }
  }

  /**
   * Returns deduplicated, strictly validated eligible videos.
   * Records audit stats & collection shortfall without padding with invalid content.
   */
  async discoverEligibleVideos() {
    let customPool = [];
    try {
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem(this.customPoolKey);
        if (stored) customPool = JSON.parse(stored);
      }
    } catch (e) {}

    const allCandidates = [...this.verifiedVideos, ...customPool];
    const seenIds = new Set();
    const seenYtIds = new Set();
    const eligible = [];
    const rejected = [];
    const rejectionReasons = {};

    for (const video of allCandidates) {
      if (!video || !video.id) continue;
      const ytId = this.extractYouTubeId(video.embedUrl);
      if (seenIds.has(video.id) || (ytId && seenYtIds.has(ytId))) {
        rejected.push({ id: video.id, title: video.title, reasons: ['duplicate_video'] });
        rejectionReasons['duplicate_video'] = (rejectionReasons['duplicate_video'] || 0) + 1;
        continue;
      }

      const check = this.validateVideo(video);
      if (check.valid) {
        seenIds.add(video.id);
        if (ytId) seenYtIds.add(ytId);
        eligible.push(video);
      } else {
        rejected.push({ id: video.id, title: video.title, reasons: check.reasons });
        check.reasons.forEach(r => {
          rejectionReasons[r] = (rejectionReasons[r] || 0) + 1;
        });
      }
    }

    this.lastAuditReport = {
      inspected: allCandidates.length,
      accepted: eligible.length,
      rejected: rejected.length,
      rejectionReasons,
      rejectedDetails: rejected,
      targetCount: this.targetCollectionSize,
      shortfall: Math.max(0, this.targetCollectionSize - eligible.length),
      rotationCycleDays: this.rotationCycleDays
    };

    return eligible;
  }

  getCollectionStatus() {
    if (!this.lastAuditReport) {
      const valid = this.verifiedVideos.filter(v => this.validateVideo(v).valid);
      return {
        validCount: valid.length,
        targetCount: this.targetCollectionSize,
        shortfall: Math.max(0, this.targetCollectionSize - valid.length),
        rotationCycleDays: this.rotationCycleDays,
        rejectedCount: this.verifiedVideos.length - valid.length,
        rejectionReasons: {}
      };
    }
    return {
      validCount: this.lastAuditReport.accepted,
      targetCount: this.targetCollectionSize,
      shortfall: this.lastAuditReport.shortfall,
      rotationCycleDays: this.rotationCycleDays,
      rejectedCount: this.lastAuditReport.rejected,
      rejectionReasons: this.lastAuditReport.rejectionReasons
    };
  }

  /**
   * Safely refreshes library with new validated batches.
   * Never deletes working records or leaves collection empty if refresh fails.
   */
  async refreshLibrary(newVideosBatch = null) {
    try {
      let currentPool = [];
      try {
        if (typeof localStorage !== 'undefined') {
          const stored = localStorage.getItem(this.customPoolKey);
          if (stored) currentPool = JSON.parse(stored);
        }
      } catch (e) {}

      if (!Array.isArray(newVideosBatch)) {
        return {
          success: true,
          addedCount: 0,
          totalPool: (await this.discoverEligibleVideos()).length,
          shortfall: Math.max(0, this.targetCollectionSize - this.verifiedVideos.length)
        };
      }

      const existingIds = new Set([...this.verifiedVideos.map(v => v.id), ...currentPool.map(v => v.id)]);
      const existingYtIds = new Set(
        [...this.verifiedVideos, ...currentPool].map(v => this.extractYouTubeId(v.embedUrl)).filter(Boolean)
      );

      const validNew = [];
      const rejected = [];

      for (const v of newVideosBatch) {
        const ytId = this.extractYouTubeId(v?.embedUrl);
        if (existingIds.has(v?.id) || (ytId && existingYtIds.has(ytId))) {
          rejected.push({ id: v?.id, reasons: ['duplicate_video'] });
          continue;
        }
        const check = this.validateVideo(v);
        if (check.valid) {
          existingIds.add(v.id);
          if (ytId) existingYtIds.add(ytId);
          validNew.push(v);
        } else {
          rejected.push({ id: v?.id, title: v?.title, reasons: check.reasons });
        }
      }

      if (validNew.length > 0 && typeof localStorage !== 'undefined') {
        const updatedPool = [...currentPool, ...validNew];
        localStorage.setItem(this.customPoolKey, JSON.stringify(updatedPool));
      }

      const eligible = await this.discoverEligibleVideos();
      return {
        success: true,
        addedCount: validNew.length,
        rejectedCount: rejected.length,
        totalPool: eligible.length,
        shortfall: Math.max(0, this.targetCollectionSize - eligible.length)
      };
    } catch (err) {
      console.warn('Library refresh encountered an issue, preserving existing working library:', err);
      return {
        success: false,
        error: err.message,
        totalPool: this.verifiedVideos.length
      };
    }
  }

  /**
   * Selects a non-repeating eligible video for the Fajr awakening challenge.
   * Works safely even when fewer than 200 valid videos are available.
   */
  async selectDailyChallengeVideo() {
    const eligible = await this.discoverEligibleVideos();
    if (!eligible || eligible.length === 0) {
      throw new Error('لم يتم العثور على فيديوهات إسلامية تعليمية موثقة بمدة أقل من أو تساوي 180 ثانية.');
    }

    const history = this.getViewingHistory();
    const seenIds = new Set(history.map(h => h.videoId));

    let unseen = eligible.filter(v => !seenIds.has(v.id));

    if (unseen.length === 0) {
      const mostRecent = history.length > 0 ? history[history.length - 1].videoId : null;
      unseen = eligible.filter(v => v.id !== mostRecent);
      if (unseen.length === 0) unseen = eligible;
    }

    const randomIndex = Math.floor(Math.random() * unseen.length);
    const selected = unseen[randomIndex];

    if (selected.durationSeconds > this.maxDurationSeconds) {
      throw new Error('الفيديو المختار يتجاوز الحد الأقصى المسموح به (180 ثانية).');
    }

    return selected;
  }

  prepareQuizForSession(video) {
    const check = this.validateVideo(video);
    if (!check.valid) {
      throw new Error(`تعذر إنشاء اختبار موثق للفيديو: ${check.reasons.join(', ')}`);
    }

    const clonedQuestions = video.questions.map((q, qIndex) => {
      const originalOptions = [...q.options];
      const correctOptionText = originalOptions[q.correctIndex];

      const shuffledOptions = [...originalOptions];
      for (let i = shuffledOptions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledOptions[i], shuffledOptions[j]] = [shuffledOptions[j], shuffledOptions[i]];
      }

      return {
        id: `q_${qIndex + 1}`,
        question: q.question,
        options: shuffledOptions,
        correctIndex: shuffledOptions.indexOf(correctOptionText),
        explanation: q.explanation,
        transcriptExcerpt: q.transcriptExcerpt,
        timestamp: q.timestamp || ''
      };
    });

    return {
      videoId: video.id,
      videoTitle: video.title,
      publisher: video.publisher,
      transcriptSource: video.transcriptSource,
      questions: clonedQuestions
    };
  }

  evaluateQuizSubmission(sessionQuiz, userAnswers) {
    if (!sessionQuiz || !sessionQuiz.questions) {
      return { passed: false, score: 0, total: 5, feedback: [] };
    }

    let correctCount = 0;
    const feedback = [];

    sessionQuiz.questions.forEach((q, index) => {
      const selectedIndex = userAnswers[index];
      const isCorrect = selectedIndex === q.correctIndex;
      if (isCorrect) correctCount++;

      feedback.push({
        questionNumber: index + 1,
        question: q.question,
        userSelected: selectedIndex !== undefined ? q.options[selectedIndex] : 'لم تتم الإجابة',
        correctAnswer: q.options[q.correctIndex],
        isCorrect,
        explanation: q.explanation,
        transcriptExcerpt: q.transcriptExcerpt,
        timestamp: q.timestamp || ''
      });
    });

    const passed = correctCount >= 4;

    return {
      passed,
      score: correctCount,
      total: 5,
      percentage: Math.round((correctCount / 5) * 100),
      feedback
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MizaVideoLibrary };
}
if (typeof window !== 'undefined') {
  window.MizaVideoLibrary = MizaVideoLibrary;
}
