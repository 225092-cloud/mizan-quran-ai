/* Mizan — admin dashboard prototype: static demo data.
   Shaped after the app's real tables (users, user_state, islamic_knowledge, chat_messages)
   but every value below is fabricated. Nothing here performs a request. */
(function () {
  'use strict';

  // Questions per hour today (index 0 = 12 ص … index 23 = 11 م), peak at 9 م.
  var hourly = [62, 41, 28, 22, 31, 96, 164, 132, 118, 142, 176, 205, 238, 224, 198, 186, 214, 268, 322, 356, 398, 412, 301, 168];
  var todayTotal = hourly.reduce(function (a, b) { return a + b; }, 0);

  // 89 previous days + today. Seeded pseudo-random keeps the demo identical on every load.
  var daily = [];
  var seed = 20261228;
  function rand() {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  }
  for (var i = 0; i < 89; i++) {
    var weekday = (i + 3) % 7; // 0 = dip day, 5-6 = weekend lift
    var weekly = weekday === 0 ? -480 : weekday >= 5 ? 340 : 0;
    var trend = i * 11.2;
    var noise = (rand() - 0.5) * 360;
    daily.push(Math.max(900, Math.round(2900 + trend + weekly + noise)));
  }
  daily.push(todayTotal);

  var users = [
    { id: 'u1', name: 'أحمد الشمري', email: 'ahmad.alshammari@gmail.com', provider: 'google', verified: true, tone: 'emerald', joinedDaysAgo: 214, lastSeenHours: 0.3, khatmah: 274, khatmahTarget: 604, streak: 34, memorized: 186, savedItems: 12 },
    { id: 'u2', name: 'مريم العتيبي', email: 'maryam.otaibi@outlook.com', provider: 'microsoft', verified: true, tone: 'gold', joinedDaysAgo: 168, lastSeenHours: 1.2, khatmah: 412, khatmahTarget: 604, streak: 61, memorized: 240, savedItems: 21 },
    { id: 'u3', name: 'يوسف الحربي', email: 'yousef.alharbi@gmail.com', provider: 'google', verified: true, tone: 'emerald', joinedDaysAgo: 92, lastSeenHours: 5, khatmah: 188, khatmahTarget: 604, streak: 12, memorized: 96, savedItems: 7 },
    { id: 'u4', name: 'نورة القحطاني', email: 'noura.alqahtani@gmail.com', provider: 'google', verified: true, tone: 'gold', joinedDaysAgo: 11, lastSeenHours: 3, khatmah: 42, khatmahTarget: 604, streak: 6, memorized: 18, savedItems: 3 },
    { id: 'u5', name: 'عبدالله المطيري', email: 'abdullah.almutairi@icloud.com', provider: 'email', verified: true, tone: 'mute', joinedDaysAgo: 305, lastSeenHours: 26, khatmah: 604, khatmahTarget: 604, streak: 0, memorized: 512, savedItems: 34 },
    { id: 'u6', name: 'فاطمة الزهراني', email: 'fatimah.alzahrani@gmail.com', provider: 'email', verified: false, tone: 'gold', joinedDaysAgo: 2, lastSeenHours: 30, khatmah: 12, khatmahTarget: 604, streak: 2, memorized: 4, savedItems: 1 },
    { id: 'u7', name: 'خالد الدوسري', email: 'khaled.aldosari@gmail.com', provider: 'google', verified: true, tone: 'emerald', joinedDaysAgo: 47, lastSeenHours: 58, khatmah: 156, khatmahTarget: 604, streak: 9, memorized: 74, savedItems: 5 },
    { id: 'u8', name: 'سارة الغامدي', email: 'sara.alghamdi@outlook.com', provider: 'microsoft', verified: true, tone: 'gold', joinedDaysAgo: 133, lastSeenHours: 0.8, khatmah: 320, khatmahTarget: 604, streak: 22, memorized: 128, savedItems: 16 },
    { id: 'u9', name: 'عمر بن سالم', email: 'omar.binsalem@gmail.com', provider: 'google', verified: true, tone: 'mute', joinedDaysAgo: 260, lastSeenHours: 12, khatmah: 540, khatmahTarget: 604, streak: 47, memorized: 430, savedItems: 28 },
    { id: 'u10', name: 'هدى الأنصاري', email: 'huda.alansari@gmail.com', provider: 'google', verified: true, tone: 'emerald', joinedDaysAgo: 71, lastSeenHours: 2.4, khatmah: 96, khatmahTarget: 604, streak: 14, memorized: 52, savedItems: 9 },
    { id: 'u11', name: 'إبراهيم النعيمي', email: 'ibrahim.alnuaimi@yahoo.com', provider: 'email', verified: true, tone: 'mute', joinedDaysAgo: 189, lastSeenHours: 76, khatmah: 210, khatmahTarget: 604, streak: 0, memorized: 88, savedItems: 4 },
    { id: 'u12', name: 'ليلى مرزوق', email: 'layla.marzouq@gmail.com', provider: 'google', verified: true, tone: 'gold', joinedDaysAgo: 6, lastSeenHours: 4, khatmah: 28, khatmahTarget: 604, streak: 4, memorized: 12, savedItems: 2 },
    { id: 'u13', name: 'محمد الفهد', email: 'mohammed.alfahad@gmail.com', provider: 'google', verified: true, tone: 'emerald', joinedDaysAgo: 412, lastSeenHours: 0.1, khatmah: 604, khatmahTarget: 604, streak: 88, memorized: 604, savedItems: 41 },
    { id: 'u14', name: 'ريم السبيعي', email: 'reem.alsubaie@gmail.com', provider: 'google', verified: true, tone: 'gold', joinedDaysAgo: 24, lastSeenHours: 9, khatmah: 74, khatmahTarget: 604, streak: 8, memorized: 36, savedItems: 6 },
    { id: 'u15', name: 'طارق العامري', email: 'tariq.alameri@outlook.com', provider: 'microsoft', verified: true, tone: 'mute', joinedDaysAgo: 154, lastSeenHours: 140, khatmah: 228, khatmahTarget: 604, streak: 3, memorized: 102, savedItems: 8 },
    { id: 'u16', name: 'أسماء الجهني', email: 'asma.aljohani@gmail.com', provider: 'google', verified: false, tone: 'emerald', joinedDaysAgo: 1, lastSeenHours: 1, khatmah: 4, khatmahTarget: 604, streak: 1, memorized: 0, savedItems: 0 },
    { id: 'u17', name: 'سلمان الرشيد', email: 'salman.alrasheed@gmail.com', provider: 'google', verified: true, tone: 'mute', joinedDaysAgo: 350, lastSeenHours: 20, khatmah: 502, khatmahTarget: 604, streak: 18, memorized: 360, savedItems: 22 },
    { id: 'u18', name: 'دانة العنزي', email: 'dana.alanazi@gmail.com', provider: 'google', verified: true, tone: 'gold', joinedDaysAgo: 16, lastSeenHours: 7, khatmah: 58, khatmahTarget: 604, streak: 5, memorized: 24, savedItems: 4 },
    { id: 'u19', name: 'ياسين الرفاعي', email: 'yassin.alrifai@hotmail.com', provider: 'email', verified: true, tone: 'emerald', joinedDaysAgo: 230, lastSeenHours: 33, khatmah: 296, khatmahTarget: 604, streak: 11, memorized: 140, savedItems: 13 },
    { id: 'u20', name: 'هبة المصري', email: 'heba.almisri@gmail.com', provider: 'google', verified: true, tone: 'gold', joinedDaysAgo: 58, lastSeenHours: 0.6, khatmah: 126, khatmahTarget: 604, streak: 19, memorized: 64, savedItems: 11 },
    { id: 'u21', name: 'زياد بن ناصر', email: 'ziyad.binnasser@gmail.com', provider: 'google', verified: true, tone: 'mute', joinedDaysAgo: 121, lastSeenHours: 96, khatmah: 174, khatmahTarget: 604, streak: 7, memorized: 80, savedItems: 6 },
    { id: 'u22', name: 'شهد البقمي', email: 'shahad.albogami@gmail.com', provider: 'google', verified: true, tone: 'emerald', joinedDaysAgo: 9, lastSeenHours: 11, khatmah: 36, khatmahTarget: 604, streak: 5, memorized: 14, savedItems: 3 },
    { id: 'u23', name: 'معاذ الكناني', email: 'muadh.alkinani@gmail.com', provider: 'google', verified: true, tone: 'gold', joinedDaysAgo: 205, lastSeenHours: 2.9, khatmah: 380, khatmahTarget: 604, streak: 26, memorized: 210, savedItems: 19 },
    { id: 'u24', name: 'جنى الشهري', email: 'jana.alshahri@outlook.com', provider: 'microsoft', verified: true, tone: 'emerald', joinedDaysAgo: 3, lastSeenHours: 0.9, khatmah: 14, khatmahTarget: 604, streak: 3, memorized: 6, savedItems: 1 }
  ];

  var knowledge = [
    { id: 'k1', title: 'تفسير آية الكرسي — سورة البقرة 255', category: 'التفسير', source: 'تفسير الميسر', reliability: 0.98, status: 'verified', addedDaysAgo: 3 },
    { id: 'k2', title: 'أسباب نزول سورة الكوثر', category: 'أسباب النزول', source: 'الواحدي', reliability: 0.93, status: 'verified', addedDaysAgo: 9 },
    { id: 'k3', title: 'حديث «إنما الأعمال بالنيات» — التخريج والدرجة', category: 'الأحاديث', source: 'صحيح البخاري', reliability: 0.99, status: 'verified', addedDaysAgo: 14 },
    { id: 'k4', title: 'أحكام صلاة الجماعة في السفر', category: 'الفقه', source: 'الإسلام سؤال وجواب', reliability: 0.91, status: 'review', addedDaysAgo: 1 },
    { id: 'k5', title: 'الإعجاز البلاغي في سورة الضحى', category: 'الإعجاز', source: 'بحث محكّم', reliability: 0.86, status: 'review', addedDaysAgo: 2 },
    { id: 'k6', title: 'غزوة بدر — خلاصة الأحداث والدروس', category: 'السيرة', source: 'الرحيق المختوم', reliability: 0.95, status: 'verified', addedDaysAgo: 21 },
    { id: 'k7', title: 'تفسير سورة الشرح — قراءة تدبرية', category: 'التفسير', source: 'تفسير السعدي', reliability: 0.9, status: 'review', addedDaysAgo: 2 },
    { id: 'k8', title: 'الأدعية القرآنية لتفريج الهمّ والضيق', category: 'التفسير', source: 'تفسير ابن كثير', reliability: 0.88, status: 'verified', addedDaysAgo: 30 },
    { id: 'k9', title: 'حديث «من حسن إسلام المرء تركه ما لا يعنيه» — الدرجة', category: 'الأحاديث', source: 'سنن الترمذي', reliability: 0.92, status: 'verified', addedDaysAgo: 33 },
    { id: 'k10', title: 'أحكام الصيام في المرض', category: 'الفقه', source: 'فتاوى إسلام ويب', reliability: 0.89, status: 'review', addedDaysAgo: 3 },
    { id: 'k11', title: 'أسباب نزول آية الدَّين — سورة البقرة 282', category: 'أسباب النزول', source: 'الواحدي', reliability: 0.87, status: 'verified', addedDaysAgo: 44 },
    { id: 'k12', title: 'إعجاز الترتيب في سورة الفجر', category: 'الإعجاز', source: 'بحث محكّم', reliability: 0.74, status: 'draft', addedDaysAgo: 5 },
    { id: 'k13', title: 'تفسير «ولقد يسرنا القرآن للذكر»', category: 'التفسير', source: 'تفسير الطبري', reliability: 0.84, status: 'review', addedDaysAgo: 4 },
    { id: 'k14', title: 'معنى الخشوع في الصلاة وعلاماته', category: 'الفقه', source: 'الإسلام سؤال وجواب', reliability: 0.82, status: 'review', addedDaysAgo: 6 }
  ];

  var questions = [
    { id: 'q1', user: 'u1', text: 'ما معنى قوله تعالى ﴿فبأي آلاء ربكما تكذبان﴾ وما الحكمة من تكرارها في سورة الرحمن؟', category: 'التفسير', latencyMs: 1420, status: 'verified', hoursAgo: 0.4 },
    { id: 'q2', user: 'u8', text: 'أشعر بالقلق قبل الامتحانات — ما الآيات التي تُذهب الهمّ؟', category: 'الأدعية', latencyMs: 1120, status: 'verified', hoursAgo: 0.9 },
    { id: 'q3', user: 'u13', text: 'ما درجة حديث «من حسن إسلام المرء تركه ما لا يعنيه»؟', category: 'الأحاديث', latencyMs: 980, status: 'verified', hoursAgo: 1.4 },
    { id: 'q4', user: 'u2', text: 'ما أسباب نزول سورة الكوثر؟', category: 'أسباب النزول', latencyMs: 1210, status: 'verified', hoursAgo: 1.8 },
    { id: 'q5', user: 'u5', text: 'هل يجوز الجمع بين الصلاتين في السفر بدون عذر؟', category: 'الأحكام', latencyMs: 2140, status: 'review', hoursAgo: 2.3 },
    { id: 'q6', user: 'u11', text: 'لخّص أحداث غزوة بدر وأبرز دروسها.', category: 'السيرة', latencyMs: 1650, status: 'verified', hoursAgo: 3.1 },
    { id: 'q7', user: 'u16', text: 'لماذا اختلف المفسرون في معنى «الصمد»؟', category: 'التفسير', latencyMs: 1880, status: 'review', hoursAgo: 4.2 },
    { id: 'q8', user: 'u21', text: 'أريد دعاءً من القرآن لتفريج الكرب.', category: 'الأدعية', latencyMs: 1120, status: 'verified', hoursAgo: 5.5 },
    { id: 'q9', user: 'u3', text: 'ما إعراب ﴿الذي﴾ في آية الكرسي؟', category: 'التفسير', latencyMs: 4310, status: 'unanswered', hoursAgo: 6.4 },
    { id: 'q10', user: 'u10', text: 'ما الإعجاز البلاغي في قوله ﴿وما أدراك ما الحاقة﴾؟', category: 'الإعجاز', latencyMs: 2380, status: 'review', hoursAgo: 7.6 },
    { id: 'q11', user: 'u17', text: 'ما أحكام الصيام في المرض المزمن؟', category: 'الأحكام', latencyMs: 1960, status: 'verified', hoursAgo: 9.2 },
    { id: 'q12', user: 'u4', text: 'ما المقصود بـ«المتشابهات» في القرآن الكريم؟', category: 'التفسير', latencyMs: 1720, status: 'verified', hoursAgo: 11.5 }
  ];

  var categories = [
    { name: 'التفسير', share: 31 },
    { name: 'أسباب النزول', share: 17 },
    { name: 'الأحكام', share: 15 },
    { name: 'السيرة', share: 13 },
    { name: 'الأدعية', share: 10 },
    { name: 'الأحاديث', share: 8 },
    { name: 'الإعجاز', share: 6 }
  ];

  window.MIZAN_MOCK = {
    isMock: true,
    admin: { name: 'عبدالرحمن', role: 'مشرف عام' },
    overview: {
      activeUsers: 1284,
      activeUsersChange: '+8.2%',
      verifiedEntries: 236,
      verifiedChange: '+4',
      pendingReview: 18,
      avgReliability: 92,
      latencySec: '1.8',
      latencyChange: '-0.3',
      latencyChangeUnit: 'ث',
      questionsChange: '+12.4%'
    },
    hourly: hourly,
    daily: daily,
    categories: categories,
    users: users,
    knowledge: knowledge,
    questions: questions
  };
})();
