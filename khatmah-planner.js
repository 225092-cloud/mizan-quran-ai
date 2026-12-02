/**
 * Miza: Quran AI - Smart Khatmah Planner & Bookmarks Manager
 * Calculates daily targets, tracks reading progress, and manages bookmarks.
 */

class MizaKhatmahPlanner {
  constructor() {
    this.storageKey = 'miza_khatmah_data';
    this.bookmarkKey = 'miza_bookmarks';
    this.loadState();
  }

  loadState() {
    const saved = localStorage.getItem(this.storageKey);
    if (saved) {
      try {
        this.data = JSON.parse(saved);
      } catch (e) {
        this.initDefaultData();
      }
    } else {
      this.initDefaultData();
    }
  }

  initDefaultData() {
    this.data = {
      targetDays: 30, // 30 days default (Ramadan / monthly pace)
      completedPages: 0,
      totalPages: 604,
      startDate: new Date().toISOString(),
      streak: 1,
      lastReadSurah: 1,
      lastReadAyah: 1,
      lastUpdated: new Date().toISOString()
    };
    this.saveState();
  }

  saveState() {
    localStorage.setItem(this.storageKey, JSON.stringify(this.data));
  }

  setTargetDays(days) {
    this.data.targetDays = parseInt(days) || 30;
    this.saveState();
  }

  addPagesRead(count = 1) {
    this.data.completedPages = Math.min(this.data.totalPages, this.data.completedPages + count);
    this.data.lastUpdated = new Date().toISOString();
    this.saveState();
  }

  removePagesRead(count = 1) {
    this.data.completedPages = Math.max(0, this.data.completedPages - count);
    this.data.lastUpdated = new Date().toISOString();
    this.saveState();
  }

  resetProgress() {
    this.data.completedPages = 0;
    this.data.lastUpdated = new Date().toISOString();
    this.saveState();
  }

  getProgressPercentage() {
    return Math.round((this.data.completedPages / this.data.totalPages) * 100);
  }

  getDailyTargetPages() {
    return Math.ceil(this.data.totalPages / this.data.targetDays);
  }

  getPagesPerPrayer() {
    // 5 daily prayers
    return Math.ceil(this.getDailyTargetPages() / 5);
  }

  setLastPosition(surahNum, ayahNum) {
    this.data.lastReadSurah = surahNum;
    this.data.lastReadAyah = ayahNum;
    this.saveState();
  }

  // Bookmarks management
  getBookmarks() {
    const raw = localStorage.getItem(this.bookmarkKey);
    return raw ? JSON.parse(raw) : [];
  }

  addBookmark(surahNumber, surahName, ayahNumber, ayahText) {
    const bookmarks = this.getBookmarks();
    const exists = bookmarks.find(b => b.surahNumber === surahNumber && b.ayahNumber === ayahNumber);
    if (!exists) {
      bookmarks.unshift({
        id: Date.now(),
        surahNumber,
        surahName,
        ayahNumber,
        ayahText: ayahText.substring(0, 80) + (ayahText.length > 80 ? '...' : ''),
        date: new Date().toLocaleDateString('ar-EG')
      });
      localStorage.setItem(this.bookmarkKey, JSON.stringify(bookmarks));
    }
    return bookmarks;
  }

  removeBookmark(id) {
    let bookmarks = this.getBookmarks();
    bookmarks = bookmarks.filter(b => b.id !== id);
    localStorage.setItem(this.bookmarkKey, JSON.stringify(bookmarks));
    return bookmarks;
  }
}

window.MizaKhatmahPlanner = MizaKhatmahPlanner;
