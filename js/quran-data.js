/**
 * Miza: Quran AI - Quran Metadata, Reciters & Core Data Provider
 * Contains 114 Surahs directory, revelation order, Juz info & offline fallbacks.
 */

const QURAN_DATA = {
  // Available Reciters with Quran.com / EveryAyah streams
  reciters: [
    {
      id: "ar.alafasy",
      name: "مشاري راشد العفاسي",
      nameEn: "Mishary Rashid Alafasy",
      server: "https://everyayah.com/data/Alafasy_128kbps/",
      bitrate: "128kbps",
      photo: "🕌"
    },
    {
      id: "ar.abdulbasitmurattal",
      name: "عبد الباسط عبد الصمد (مرتل)",
      nameEn: "Abdul Basit (Murattal)",
      server: "https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/",
      bitrate: "192kbps",
      photo: "🎙️"
    },
    {
      id: "ar.abdulbasitmujawwad",
      name: "عبد الباسط عبد الصمد (مجود)",
      nameEn: "Abdul Basit (Mujawwad)",
      server: "https://everyayah.com/data/Abdul_Basit_Mujawwad_128kbps/",
      bitrate: "128kbps",
      photo: "✨"
    },
    {
      id: "ar.husary",
      name: "محمود خليل الحصري (معلم)",
      nameEn: "Mahmoud Khalil Al-Husary",
      server: "https://everyayah.com/data/Husary_128kbps/",
      bitrate: "128kbps",
      photo: "📖"
    },
    {
      id: "ar.minshawi",
      name: "محمد صديق المنشاوي (مرتل)",
      nameEn: "Mohamed Siddiq El-Minshawi",
      server: "https://everyayah.com/data/Minshawy_Murattal_128kbps/",
      bitrate: "128kbps",
      photo: "🌟"
    },
    {
      id: "ar.maher",
      name: "ماهر المعيقلي",
      nameEn: "Maher Al-Muaiqly",
      server: "https://everyayah.com/data/MaherAlMuaiqly128kbps/",
      bitrate: "128kbps",
      photo: "🕋"
    },
    {
      id: "ar.ghamadi",
      name: "سعد الغامدي",
      nameEn: "Saad Al-Ghamdi",
      server: "https://everyayah.com/data/Ghamadi_40kbps/",
      bitrate: "40kbps",
      photo: "🤲"
    }
  ],

  // Complete 114 Surahs Directory
  surahs: [
    { number: 1, name: "الفاتحة", englishName: "Al-Faatiha", englishNameTranslation: "The Opening", numberOfAyahs: 7, revelationType: "Meccan", revelationOrder: 5, juz: 1 },
    { number: 2, name: "البقرة", englishName: "Al-Baqara", englishNameTranslation: "The Cow", numberOfAyahs: 286, revelationType: "Medinan", revelationOrder: 87, juz: 1 },
    { number: 3, name: "آل عمران", englishName: "Aal-i-Imraan", englishNameTranslation: "The Family of Imraan", numberOfAyahs: 200, revelationType: "Medinan", revelationOrder: 89, juz: 3 },
    { number: 4, name: "النساء", englishName: "An-Nisaa", englishNameTranslation: "The Women", numberOfAyahs: 176, revelationType: "Medinan", revelationOrder: 92, juz: 4 },
    { number: 5, name: "المائدة", englishName: "Al-Maaida", englishNameTranslation: "The Table Spread", numberOfAyahs: 120, revelationType: "Medinan", revelationOrder: 112, juz: 6 },
    { number: 6, name: "الأنعام", englishName: "Al-An'aam", englishNameTranslation: "The Cattle", numberOfAyahs: 165, revelationType: "Meccan", revelationOrder: 55, juz: 7 },
    { number: 7, name: "الأعراف", englishName: "Al-A'raaf", englishNameTranslation: "The Heights", numberOfAyahs: 206, revelationType: "Meccan", revelationOrder: 39, juz: 8 },
    { number: 8, name: "الأنفال", englishName: "Al-Anfaal", englishNameTranslation: "The Spoils of War", numberOfAyahs: 75, revelationType: "Medinan", revelationOrder: 88, juz: 9 },
    { number: 9, name: "التوبة", englishName: "At-Tawba", englishNameTranslation: "The Repentance", numberOfAyahs: 129, revelationType: "Medinan", revelationOrder: 113, juz: 10 },
    { number: 10, name: "يونس", englishName: "Yunus", englishNameTranslation: "Jonas", numberOfAyahs: 109, revelationType: "Meccan", revelationOrder: 51, juz: 11 },
    { number: 11, name: "هود", englishName: "Hud", englishNameTranslation: "Hud", numberOfAyahs: 123, revelationType: "Meccan", revelationOrder: 52, juz: 11 },
    { number: 12, name: "يوسف", englishName: "Yusuf", englishNameTranslation: "Joseph", numberOfAyahs: 111, revelationType: "Meccan", revelationOrder: 53, juz: 12 },
    { number: 13, name: "الرعد", englishName: "Ar-Ra'd", englishNameTranslation: "The Thunder", numberOfAyahs: 43, revelationType: "Medinan", revelationOrder: 96, juz: 13 },
    { number: 14, name: "إبراهيم", englishName: "Ibrahim", englishNameTranslation: "Abraham", numberOfAyahs: 52, revelationType: "Meccan", revelationOrder: 72, juz: 13 },
    { number: 15, name: "الحجر", englishName: "Al-Hijr", englishNameTranslation: "The Rock", numberOfAyahs: 99, revelationType: "Meccan", revelationOrder: 54, juz: 14 },
    { number: 16, name: "النحل", englishName: "An-Nahl", englishNameTranslation: "The Bee", numberOfAyahs: 128, revelationType: "Meccan", revelationOrder: 70, juz: 14 },
    { number: 17, name: "الإسراء", englishName: "Al-Israa", englishNameTranslation: "The Night Journey", numberOfAyahs: 111, revelationType: "Meccan", revelationOrder: 50, juz: 15 },
    { number: 18, name: "الكهف", englishName: "Al-Kahf", englishNameTranslation: "The Cave", numberOfAyahs: 110, revelationType: "Meccan", revelationOrder: 69, juz: 15 },
    { number: 19, name: "مريم", englishName: "Maryam", englishNameTranslation: "Mary", numberOfAyahs: 98, revelationType: "Meccan", revelationOrder: 44, juz: 16 },
    { number: 20, name: "طه", englishName: "Taa-Haa", englishNameTranslation: "Ta-Ha", numberOfAyahs: 135, revelationType: "Meccan", revelationOrder: 45, juz: 16 },
    { number: 21, name: "الأنبياء", englishName: "Al-Anbiyaa", englishNameTranslation: "The Prophets", numberOfAyahs: 112, revelationType: "Meccan", revelationOrder: 73, juz: 17 },
    { number: 22, name: "الحج", englishName: "Al-Hajj", englishNameTranslation: "The Pilgrimage", numberOfAyahs: 78, revelationType: "Medinan", revelationOrder: 103, juz: 17 },
    { number: 23, name: "المؤمنون", englishName: "Al-Muminoon", englishNameTranslation: "The Believers", numberOfAyahs: 118, revelationType: "Meccan", revelationOrder: 74, juz: 18 },
    { number: 24, name: "النور", englishName: "An-Noor", englishNameTranslation: "The Light", numberOfAyahs: 64, revelationType: "Medinan", revelationOrder: 102, juz: 18 },
    { number: 25, name: "الفرقان", englishName: "Al-Furqaan", englishNameTranslation: "The Criterion", numberOfAyahs: 77, revelationType: "Meccan", revelationOrder: 42, juz: 18 },
    { number: 26, name: "الشعراء", englishName: "Ash-Shu'araa", englishNameTranslation: "The Poets", numberOfAyahs: 227, revelationType: "Meccan", revelationOrder: 47, juz: 19 },
    { number: 27, name: "النمل", englishName: "An-Naml", englishNameTranslation: "The Ant", numberOfAyahs: 93, revelationType: "Meccan", revelationOrder: 48, juz: 19 },
    { number: 28, name: "القصص", englishName: "Al-Qasas", englishNameTranslation: "The Stories", numberOfAyahs: 88, revelationType: "Meccan", revelationOrder: 49, juz: 20 },
    { number: 29, name: "العنكبوت", englishName: "Al-Ankaboot", englishNameTranslation: "The Spider", numberOfAyahs: 69, revelationType: "Meccan", revelationOrder: 85, juz: 20 },
    { number: 30, name: "الروم", englishName: "Ar-Room", englishNameTranslation: "The Romans", numberOfAyahs: 60, revelationType: "Meccan", revelationOrder: 84, juz: 21 },
    { number: 31, name: "لقمان", englishName: "Luqman", englishNameTranslation: "Luqman", numberOfAyahs: 34, revelationType: "Meccan", revelationOrder: 57, juz: 21 },
    { number: 32, name: "السجدة", englishName: "As-Sajda", englishNameTranslation: "The Prostration", numberOfAyahs: 30, revelationType: "Meccan", revelationOrder: 75, juz: 21 },
    { number: 33, name: "الأحزاب", englishName: "Al-Ahzaab", englishNameTranslation: "The Clans", numberOfAyahs: 73, revelationType: "Medinan", revelationOrder: 90, juz: 21 },
    { number: 34, name: "سبأ", englishName: "Saba", englishNameTranslation: "Sheba", numberOfAyahs: 54, revelationType: "Meccan", revelationOrder: 58, juz: 22 },
    { number: 35, name: "فاطر", englishName: "Faatir", englishNameTranslation: "The Originator", numberOfAyahs: 45, revelationType: "Meccan", revelationOrder: 43, juz: 22 },
    { number: 36, name: "يس", englishName: "Yaseen", englishNameTranslation: "Yaseen", numberOfAyahs: 83, revelationType: "Meccan", revelationOrder: 41, juz: 22 },
    { number: 37, name: "الصافات", englishName: "As-Saaffaat", englishNameTranslation: "Those drawn up in Ranks", numberOfAyahs: 182, revelationType: "Meccan", revelationOrder: 56, juz: 23 },
    { number: 38, name: "ص", englishName: "Saad", englishNameTranslation: "The Letter Saad", numberOfAyahs: 88, revelationType: "Meccan", revelationOrder: 38, juz: 23 },
    { number: 39, name: "الزمر", englishName: "Az-Zumar", englishNameTranslation: "The Groups", numberOfAyahs: 75, revelationType: "Meccan", revelationOrder: 59, juz: 23 },
    { number: 40, name: "غافر", englishName: "Ghafir", englishNameTranslation: "The Forgiver God", numberOfAyahs: 85, revelationType: "Meccan", revelationOrder: 60, juz: 24 },
    { number: 41, name: "فصلت", englishName: "Fussilat", englishNameTranslation: "Explained in Detail", numberOfAyahs: 54, revelationType: "Meccan", revelationOrder: 61, juz: 24 },
    { number: 42, name: "الشورى", englishName: "Ash-Shura", englishNameTranslation: "Consultation", numberOfAyahs: 53, revelationType: "Meccan", revelationOrder: 62, juz: 25 },
    { number: 43, name: "الزخرف", englishName: "Az-Zukhruf", englishNameTranslation: "The Gold Adornment", numberOfAyahs: 89, revelationType: "Meccan", revelationOrder: 63, juz: 25 },
    { number: 44, name: "الدخان", englishName: "Ad-Dukhaan", englishNameTranslation: "The Smoke", numberOfAyahs: 59, revelationType: "Meccan", revelationOrder: 64, juz: 25 },
    { number: 45, name: "الجاثية", englishName: "Al-Jaathiya", englishNameTranslation: "Crouching", numberOfAyahs: 37, revelationType: "Meccan", revelationOrder: 65, juz: 25 },
    { number: 46, name: "الأحقاف", englishName: "Al-Ahqaf", englishNameTranslation: "The Dunes", numberOfAyahs: 35, revelationType: "Meccan", revelationOrder: 66, juz: 26 },
    { number: 47, name: "محمد", englishName: "Muhammad", englishNameTranslation: "Muhammad", numberOfAyahs: 38, revelationType: "Medinan", revelationOrder: 95, juz: 26 },
    { number: 48, name: "الفتح", englishName: "Al-Fath", englishNameTranslation: "The Victory", numberOfAyahs: 29, revelationType: "Medinan", revelationOrder: 111, juz: 26 },
    { number: 49, name: "الحجرات", englishName: "Al-Hujuraat", englishNameTranslation: "The Inner Apartments", numberOfAyahs: 18, revelationType: "Medinan", revelationOrder: 106, juz: 26 },
    { number: 50, name: "ق", englishName: "Qaaf", englishNameTranslation: "The Letter Qaaf", numberOfAyahs: 45, revelationType: "Meccan", revelationOrder: 34, juz: 26 },
    { number: 51, name: "الذاريات", englishName: "Adh-Dhaariyat", englishNameTranslation: "The Winnowing Winds", numberOfAyahs: 60, revelationType: "Meccan", revelationOrder: 67, juz: 26 },
    { number: 52, name: "الطور", englishName: "At-Toor", englishNameTranslation: "The Mount", numberOfAyahs: 49, revelationType: "Meccan", revelationOrder: 76, juz: 27 },
    { number: 53, name: "النجم", englishName: "An-Najm", englishNameTranslation: "The Star", numberOfAyahs: 62, revelationType: "Meccan", revelationOrder: 23, juz: 27 },
    { number: 54, name: "القمر", englishName: "Al-Qamar", englishNameTranslation: "The Moon", numberOfAyahs: 55, revelationType: "Meccan", revelationOrder: 37, juz: 27 },
    { number: 55, name: "الرحمن", englishName: "Ar-Rahmaan", englishNameTranslation: "The Beneficent", numberOfAyahs: 78, revelationType: "Medinan", revelationOrder: 97, juz: 27 },
    { number: 56, name: "الواقعة", englishName: "Al-Waaqia", englishNameTranslation: "The Inevitable", numberOfAyahs: 96, revelationType: "Meccan", revelationOrder: 46, juz: 27 },
    { number: 57, name: "الحديد", englishName: "Al-Hadid", englishNameTranslation: "The Iron", numberOfAyahs: 29, revelationType: "Medinan", revelationOrder: 94, juz: 27 },
    { number: 58, name: "المجادلة", englishName: "Al-Mujaadila", englishNameTranslation: "The Pleading Woman", numberOfAyahs: 22, revelationType: "Medinan", revelationOrder: 105, juz: 28 },
    { number: 59, name: "الحشر", englishName: "Al-Hashr", englishNameTranslation: "The Exile", numberOfAyahs: 24, revelationType: "Medinan", revelationOrder: 101, juz: 28 },
    { number: 60, name: "الممتحنة", englishName: "Al-Mumtahana", englishNameTranslation: "She that is to be examined", numberOfAyahs: 13, revelationType: "Medinan", revelationOrder: 91, juz: 28 },
    { number: 61, name: "الصف", englishName: "As-Saff", englishNameTranslation: "The Ranks", numberOfAyahs: 14, revelationType: "Medinan", revelationOrder: 109, juz: 28 },
    { number: 62, name: "الجمعة", englishName: "Al-Jumu'a", englishNameTranslation: "Friday", numberOfAyahs: 11, revelationType: "Medinan", revelationOrder: 110, juz: 28 },
    { number: 63, name: "المنافقون", englishName: "Al-Munaafiqoon", englishNameTranslation: "The Hypocrites", numberOfAyahs: 11, revelationType: "Medinan", revelationOrder: 104, juz: 28 },
    { number: 64, name: "التغابن", englishName: "At-Taghaabun", englishNameTranslation: "Mutual Disillusion", numberOfAyahs: 18, revelationType: "Medinan", revelationOrder: 108, juz: 28 },
    { number: 65, name: "الطلاق", englishName: "At-Talaaq", englishNameTranslation: "Divorce", numberOfAyahs: 12, revelationType: "Medinan", revelationOrder: 99, juz: 28 },
    { number: 66, name: "التحريم", englishName: "At-Tahrim", englishNameTranslation: "The Prohibition", numberOfAyahs: 12, revelationType: "Medinan", revelationOrder: 107, juz: 28 },
    { number: 67, name: "الملك", englishName: "Al-Mulk", englishNameTranslation: "The Sovereignty", numberOfAyahs: 30, revelationType: "Meccan", revelationOrder: 77, juz: 29 },
    { number: 68, name: "القلم", englishName: "Al-Qalam", englishNameTranslation: "The Pen", numberOfAyahs: 52, revelationType: "Meccan", revelationOrder: 2, juz: 29 },
    { number: 69, name: "الحاقة", englishName: "Al-Haaqqa", englishNameTranslation: "The Reality", numberOfAyahs: 52, revelationType: "Meccan", revelationOrder: 78, juz: 29 },
    { number: 70, name: "المعارج", englishName: "Al-Ma'aarij", englishNameTranslation: "The Ascending Stairways", numberOfAyahs: 44, revelationType: "Meccan", revelationOrder: 79, juz: 29 },
    { number: 71, name: "نوح", englishName: "Nooh", englishNameTranslation: "Noah", numberOfAyahs: 28, revelationType: "Meccan", revelationOrder: 71, juz: 29 },
    { number: 72, name: "الجن", englishName: "Al-Jinn", englishNameTranslation: "The Jinn", numberOfAyahs: 28, revelationType: "Meccan", revelationOrder: 40, juz: 29 },
    { number: 73, name: "المزمل", englishName: "Al-Muzzammil", englishNameTranslation: "The Enshrouded One", numberOfAyahs: 20, revelationType: "Meccan", revelationOrder: 3, juz: 29 },
    { number: 74, name: "المدثر", englishName: "Al-Muddaththir", englishNameTranslation: "The Cloaked One", numberOfAyahs: 56, revelationType: "Meccan", revelationOrder: 4, juz: 29 },
    { number: 75, name: "القيامة", englishName: "Al-Qiyaama", englishNameTranslation: "The Resurrection", numberOfAyahs: 40, revelationType: "Meccan", revelationOrder: 31, juz: 29 },
    { number: 76, name: "الإنسان", englishName: "Al-Insaan", englishNameTranslation: "Man", numberOfAyahs: 31, revelationType: "Medinan", revelationOrder: 98, juz: 29 },
    { number: 77, name: "المرسلات", englishName: "Al-Mursalaat", englishNameTranslation: "The Emissaries", numberOfAyahs: 50, revelationType: "Meccan", revelationOrder: 33, juz: 29 },
    { number: 78, name: "النبأ", englishName: "An-Naba", englishNameTranslation: "The Announcement", numberOfAyahs: 40, revelationType: "Meccan", revelationOrder: 80, juz: 30 },
    { number: 79, name: "النازعات", englishName: "An-Naazi'aat", englishNameTranslation: "Those who drag forth", numberOfAyahs: 46, revelationType: "Meccan", revelationOrder: 81, juz: 30 },
    { number: 80, name: "عبس", englishName: "Abasa", englishNameTranslation: "He frowned", numberOfAyahs: 42, revelationType: "Meccan", revelationOrder: 24, juz: 30 },
    { number: 81, name: "التكوير", englishName: "At-Takwir", englishNameTranslation: "The Overthrowing", numberOfAyahs: 29, revelationType: "Meccan", revelationOrder: 7, juz: 30 },
    { number: 82, name: "الانفطار", englishName: "Al-Infitaar", englishNameTranslation: "The Cleaving", numberOfAyahs: 19, revelationType: "Meccan", revelationOrder: 82, juz: 30 },
    { number: 83, name: "المطففين", englishName: "Al-Mutaffifin", englishNameTranslation: "Defrauding", numberOfAyahs: 36, revelationType: "Meccan", revelationOrder: 86, juz: 30 },
    { number: 84, name: "الانشقاق", englishName: "Al-Inshiqaaq", englishNameTranslation: "The Splitting Open", numberOfAyahs: 25, revelationType: "Meccan", revelationOrder: 83, juz: 30 },
    { number: 85, name: "البروج", englishName: "Al-Burooj", englishNameTranslation: "The Constellations", numberOfAyahs: 22, revelationType: "Meccan", revelationOrder: 27, juz: 30 },
    { number: 86, name: "الطارق", englishName: "At-Taariq", englishNameTranslation: "The Morning Star", numberOfAyahs: 17, revelationType: "Meccan", revelationOrder: 36, juz: 30 },
    { number: 87, name: "الأعلى", englishName: "Al-A'laa", englishNameTranslation: "The Most High", numberOfAyahs: 19, revelationType: "Meccan", revelationOrder: 8, juz: 30 },
    { number: 88, name: "الغاشية", englishName: "Al-Ghaashiya", englishNameTranslation: "The Overwhelming", numberOfAyahs: 26, revelationType: "Meccan", revelationOrder: 68, juz: 30 },
    { number: 89, name: "الفجر", englishName: "Al-Fajr", englishNameTranslation: "The Dawn", numberOfAyahs: 30, revelationType: "Meccan", revelationOrder: 10, juz: 30 },
    { number: 90, name: "البلد", englishName: "Al-Balad", englishNameTranslation: "The City", numberOfAyahs: 20, revelationType: "Meccan", revelationOrder: 35, juz: 30 },
    { number: 91, name: "الشمس", englishName: "Ash-Shams", englishNameTranslation: "The Sun", numberOfAyahs: 15, revelationType: "Meccan", revelationOrder: 26, juz: 30 },
    { number: 92, name: "الليل", englishName: "Al-Layl", englishNameTranslation: "The Night", numberOfAyahs: 21, revelationType: "Meccan", revelationOrder: 9, juz: 30 },
    { number: 93, name: "الضحى", englishName: "Ad-Dhuhaa", englishNameTranslation: "The Morning Hours", numberOfAyahs: 11, revelationType: "Meccan", revelationOrder: 11, juz: 30 },
    { number: 94, name: "الشرح", englishName: "Ash-Sharh", englishNameTranslation: "The Consolation", numberOfAyahs: 8, revelationType: "Meccan", revelationOrder: 12, juz: 30 },
    { number: 95, name: "التين", englishName: "At-Teen", englishNameTranslation: "The Fig", numberOfAyahs: 8, revelationType: "Meccan", revelationOrder: 28, juz: 30 },
    { number: 96, name: "العلق", englishName: "Al-Alaq", englishNameTranslation: "The Clot", numberOfAyahs: 19, revelationType: "Meccan", revelationOrder: 1, juz: 30 },
    { number: 97, name: "القدر", englishName: "Al-Qadr", englishNameTranslation: "The Power, Fate", numberOfAyahs: 5, revelationType: "Meccan", revelationOrder: 25, juz: 30 },
    { number: 98, name: "البينة", englishName: "Al-Bayyina", englishNameTranslation: "The Clear Proof", numberOfAyahs: 8, revelationType: "Medinan", revelationOrder: 100, juz: 30 },
    { number: 99, name: "الزلزلة", englishName: "Az-Zalzala", englishNameTranslation: "The Earthquake", numberOfAyahs: 8, revelationType: "Medinan", revelationOrder: 93, juz: 30 },
    { number: 100, name: "العاديات", englishName: "Al-Aadiyaat", englishNameTranslation: "The Courser", numberOfAyahs: 11, revelationType: "Meccan", revelationOrder: 14, juz: 30 },
    { number: 101, name: "القارعة", englishName: "Al-Qaari'a", englishNameTranslation: "The Calamity", numberOfAyahs: 11, revelationType: "Meccan", revelationOrder: 30, juz: 30 },
    { number: 102, name: "التكاثر", englishName: "At-Takaathur", englishNameTranslation: "Competition in increase", numberOfAyahs: 8, revelationType: "Meccan", revelationOrder: 16, juz: 30 },
    { number: 103, name: "العصر", englishName: "Al-Asr", englishNameTranslation: "The Declining Day, Epoch", numberOfAyahs: 3, revelationType: "Meccan", revelationOrder: 13, juz: 30 },
    { number: 104, name: "الهمزة", englishName: "Al-Humaza", englishNameTranslation: "The Traducer", numberOfAyahs: 9, revelationType: "Meccan", revelationOrder: 32, juz: 30 },
    { number: 105, name: "الفيل", englishName: "Al-Feel", englishNameTranslation: "The Elephant", numberOfAyahs: 5, revelationType: "Meccan", revelationOrder: 19, juz: 30 },
    { number: 106, name: "قريش", englishName: "Quraysh", englishNameTranslation: "Quraysh", numberOfAyahs: 4, revelationType: "Meccan", revelationOrder: 29, juz: 30 },
    { number: 107, name: "الماعون", englishName: "Al-Maa'oon", englishNameTranslation: "Small Kindnesses", numberOfAyahs: 7, revelationType: "Meccan", revelationOrder: 17, juz: 30 },
    { number: 108, name: "الكوثر", englishName: "Al-Kawthar", englishNameTranslation: "Abundance", numberOfAyahs: 3, revelationType: "Meccan", revelationOrder: 15, juz: 30 },
    { number: 109, name: "الكافرون", englishName: "Al-Kaafiroon", englishNameTranslation: "The Disbelievers", numberOfAyahs: 6, revelationType: "Meccan", revelationOrder: 18, juz: 30 },
    { number: 110, name: "النصر", englishName: "An-Nasr", englishNameTranslation: "Divine Support", numberOfAyahs: 3, revelationType: "Medinan", revelationOrder: 114, juz: 30 },
    { number: 111, name: "المسد", englishName: "Al-Masad", englishNameTranslation: "Palm Fibre", numberOfAyahs: 5, revelationType: "Meccan", revelationOrder: 6, juz: 30 },
    { number: 112, name: "الإخلاص", englishName: "Al-Ikhlaas", englishNameTranslation: "Sincerity", numberOfAyahs: 4, revelationType: "Meccan", revelationOrder: 22, juz: 30 },
    { number: 113, name: "الفلق", englishName: "Al-Falaq", englishNameTranslation: "The Daybreak", numberOfAyahs: 5, revelationType: "Meccan", revelationOrder: 20, juz: 30 },
    { number: 114, name: "الناس", englishName: "An-Naas", englishNameTranslation: "Mankind", numberOfAyahs: 6, revelationType: "Meccan", revelationOrder: 21, juz: 30 }
  ],

  // In-memory cache for loaded Surahs
  surahCache: {},

  // Pre-cached popular Surahs for instant offline reading
  preloadedSurahs: {
    1: {
      number: 1,
      name: "سُورَةُ ٱلْفَاتِحَةِ",
      ayahs: [
        { numberInSurah: 1, text: "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ", translation: "In the name of Allah, the Entirely Merciful, the Especially Merciful.", tafsir: "أبتدئ قراءتي مستعينا بالله، الرحمن الذي وسعت رحمته كل شيء، الرحيم بالمؤمنين." },
        { numberInSurah: 2, text: "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ", translation: "[All] praise is [due] to Allah, Lord of the worlds -", tafsir: "الثناء الكامل والشكر الخالص لله وحده، خالق المخلوقات ومدبر شؤونها ومربيها بنعمه." },
        { numberInSurah: 3, text: "ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ", translation: "The Entirely Merciful, the Especially Merciful,", tafsir: "ذو الرحمة الواسعة الشاملة لجميع الخلائق، والرحمة الخاصة بالمؤمنين." },
        { numberInSurah: 4, text: "مَـٰلِكِ يَوْمِ ٱلدِّينِ", translation: "Sovereign of the Day of Recompense.", tafsir: "الملك المتصرف وحده بيوم الجزاء والحساب وهو يوم القيامة." },
        { numberInSurah: 5, text: "إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ", translation: "It is You we worship and You we ask for help.", tafsir: "نخصك وحدك بالعبادة، ونطلب منك وحدك العون والتوفيق في كل أمورنا." },
        { numberInSurah: 6, text: "ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ", translation: "Guide us to the straight path -", tafsir: "وفقنا وأرشدنا وثبتنا على الصراط السوي، وهو دين الإسلام الحق." },
        { numberInSurah: 7, text: "صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ", translation: "The path of those upon whom You have bestowed favor, not of those who have evoked [Your] anger or of those who are astray.", tafsir: "طريق النبيين والصدّيقين والشهداء والصالحين، غير طريق المغضوب عليهم (اليهود) ولا الضالين (النصارى)." }
      ]
    },
    112: {
      number: 112,
      name: "سُورَةُ الإِخْلَاصِ",
      ayahs: [
        { numberInSurah: 1, text: "قُلْ هُوَ اللَّهُ أَحَدٌ", translation: "Say, 'He is Allah, [who is] One,", tafsir: "قل أيها الرسول لمن سألك عن صفة ربك: هو الله المتفرد بالألوهية والربوبية والأسماء والصفات." },
        { numberInSurah: 2, text: "اللَّهُ الصَّمَدُ", translation: "Allah, the Eternal Refuge.", tafsir: "السيد الذي تصمد إليه جميع الخلائق وتقصده في حوائجها ورغائبها." },
        { numberInSurah: 3, text: "لَمْ يَلِدْ وَلَمْ يُولَدْ", translation: "He neither begets nor is born,", tafsir: "ليس له ولد ولا والد، منزه عن صفات النقص والمماثلة." },
        { numberInSurah: 4, text: "وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ", translation: "Nor is there to Him any equivalent.'", tafsir: "ولم يكن له مماثل أو مكافئ في أسمائه وصفاته وأفعاله." }
      ]
    },
    113: {
      number: 113,
      name: "سُورَةُ الفَلَقِ",
      ayahs: [
        { numberInSurah: 1, text: "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ", translation: "Say, 'I seek refuge in the Lord of daybreak", tafsir: "قل أعتصم وألتجئ برب الصبح وفالقه." },
        { numberInSurah: 2, text: "مِن شَرِّ مَا خَلَقَ", translation: "From the evil of that which He created", tafsir: "من شرور جميع المخلوقات وأذاها." },
        { numberInSurah: 3, text: "وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ", translation: "And from the evil of darkness when it settles", tafsir: "ومن شر الليل وما يدب فيه إذا أظلم ودخل." },
        { numberInSurah: 4, text: "وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ", translation: "And from the evil of the blowers in knots", tafsir: "ومن شر السواحر والنفث في العقد بقصد الإيذاء." },
        { numberInSurah: 5, text: "وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ", translation: "And from the evil of an envier when he envies.'", tafsir: "ومن شر كل حاسد يتمنى زوال النعمة عن غيره." }
      ]
    },
    114: {
      number: 114,
      name: "سُورَةُ النَّاسِ",
      ayahs: [
        { numberInSurah: 1, text: "قُلْ أَعُوذُ بِرَبِّ النَّاسِ", translation: "Say, 'I seek refuge in the Lord of mankind,", tafsir: "قل أعتصم وأحتمي برب البشر وخالقهم." },
        { numberInSurah: 2, text: "مَلِكِ النَّاسِ", translation: "The Sovereign of mankind.", tafsir: "ملكهم المتصرف في شؤونهم وأحوالهم." },
        { numberInSurah: 3, text: "إِلَٰهِ النَّاسِ", translation: "The God of mankind,", tafsir: "معبودهم الحق الذي لا معبود سواه." },
        { numberInSurah: 4, text: "مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ", translation: "From the evil of the retreating whisperer -", tafsir: "من شر الشيطان الذي يوسوس عند الغفلة ويختفي ويخنس عند ذكر الله." },
        { numberInSurah: 5, text: "الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ", translation: "Who whispers into the breasts of mankind -", tafsir: "الذي ينفث الشكوك والخواطر الرديئة في قلوب الخلق." },
        { numberInSurah: 6, text: "مِنَ الْجِنَّةِ وَالنَّاسِ", translation: "From among the jinn and mankind.'", tafsir: "من شياطين الجن ومن شياطين الإنس." }
      ]
    }
  },

  /**
   * Fetch complete Surah data (Arabic text, translation, tafsir)
   */
  async getSurah(surahNumber) {
    if (this.surahCache[surahNumber]) {
      return this.surahCache[surahNumber];
    }

    // Check preloaded first for speed
    if (this.preloadedSurahs[surahNumber]) {
      this.surahCache[surahNumber] = this.preloadedSurahs[surahNumber];
      return this.preloadedSurahs[surahNumber];
    }

    try {
      // Fetch Arabic Uthmani text, English translation, and Tafsir Al-Muyassar
      const multiRes = await fetch(`https://api.alquran.cloud/v1/surah/${surahNumber}/editions/quran-uthmani,en.sahih,ar.muyassar`);
      const meta = this.surahs.find(s => s.number === surahNumber);

      if (multiRes.ok) {
        const multiData = await multiRes.json();
        const arabicData = multiData.data[0];
        const transData = multiData.data[1];
        const tafsirData = multiData.data[2];

        const ayahs = arabicData.ayahs.map((ayah, index) => {
          let cleanText = ayah.text;
          if (surahNumber !== 1 && ayah.numberInSurah === 1) {
            cleanText = cleanText.replace(/^(بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ |بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ )/, '');
          }

          return {
            numberInSurah: ayah.numberInSurah,
            numberOverall: ayah.number,
            text: cleanText,
            translation: transData?.ayahs?.[index]?.text || "",
            tafsir: tafsirData?.ayahs?.[index]?.text || `تفسير الآية ${ayah.numberInSurah} من سورة ${meta ? meta.name : ''}`
          };
        });

        const surahResult = {
          number: arabicData.number,
          name: meta ? meta.name : arabicData.name,
          englishName: arabicData.englishName,
          numberOfAyahs: meta ? meta.numberOfAyahs : ayahs.length,
          ayahs: ayahs
        };

        this.surahCache[surahNumber] = surahResult;
        return surahResult;
      }

      // Fallback to separate endpoints if multi edition fails
      const [arabicRes, transRes] = await Promise.all([
        fetch(`https://api.alquran.cloud/v1/surah/${surahNumber}/quran-uthmani`),
        fetch(`https://api.alquran.cloud/v1/surah/${surahNumber}/en.sahih`)
      ]);

      const arabicData = await arabicRes.json();
      const transData = await transRes.json();

      const ayahs = arabicData.data.ayahs.map((ayah, index) => {
        let cleanText = ayah.text;
        if (surahNumber !== 1 && ayah.numberInSurah === 1) {
          cleanText = cleanText.replace(/^(بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ |بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ )/, '');
        }

        return {
          numberInSurah: ayah.numberInSurah,
          numberOverall: ayah.number,
          text: cleanText,
          translation: transData?.data?.ayahs?.[index]?.text || "",
          tafsir: `تفسير وبيان الآية ${ayah.numberInSurah}`
        };
      });

      const surahResult = {
        number: arabicData.data.number,
        name: meta ? meta.name : arabicData.data.name,
        englishName: arabicData.data.englishName,
        numberOfAyahs: meta ? meta.numberOfAyahs : ayahs.length,
        ayahs: ayahs
      };

      this.surahCache[surahNumber] = surahResult;
      return surahResult;
    } catch (err) {
      console.warn("Could not fetch remote Surah, falling back to local metadata", err);
      // Construct fallback view
      const meta = this.surahs.find(s => s.number === surahNumber);
      return {
        number: surahNumber,
        name: meta ? meta.name : `سورة رقم ${surahNumber}`,
        ayahs: [
          {
            numberInSurah: 1,
            text: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
            translation: "In the name of Allah, the Entirely Merciful, the Especially Merciful.",
            tafsir: "تعذر الاتصال بالخادم لجلب كامل السورة. يرجى التأكد من اتصال الإنترنت."
          }
        ]
      };
    }
  },

  /**
   * Helper to format three-digit audio ayah IDs for EveryAyah
   * e.g. Surah 1 Ayah 1 -> 001001.mp3
   */
  getAudioUrl(reciterServer, surahNum, ayahNum) {
    const sStr = String(surahNum).padStart(3, '0');
    const aStr = String(ayahNum).padStart(3, '0');
    return `${reciterServer}${sStr}${aStr}.mp3`;
  }
};

window.QURAN_DATA = QURAN_DATA;
