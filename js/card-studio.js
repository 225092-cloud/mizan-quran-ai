/**
 * Miza: Quran AI - Ayah Card Studio
 * Generates beautiful, high-resolution Islamic shareable cards using HTML5 Canvas.
 */

class MizaCardStudio {
  constructor() {
    this.currentAyah = null;
    this.currentSurahName = "";
    this.theme = "emerald"; // 'emerald', 'midnight', 'ivory', 'gold'
    this.includeTranslation = true;
  }

  openStudio(ayahText, surahName, ayahNumber, translation = "") {
    this.currentAyah = {
      text: ayahText,
      surahName: surahName,
      number: ayahNumber,
      translation: translation
    };

    const modal = document.getElementById('card-studio-modal');
    if (modal) {
      modal.classList.remove('hidden');
      this.renderPreview();
    }
  }

  setTheme(themeName) {
    this.theme = themeName;
    this.renderPreview();
  }

  toggleTranslation(show) {
    this.includeTranslation = show;
    this.renderPreview();
  }

  renderPreview() {
    const canvas = document.getElementById('card-studio-canvas');
    if (!canvas || !this.currentAyah) return;

    const ctx = canvas.getContext('2d');
    const width = 1080;
    const height = 1350; // 4:5 Instagram / WhatsApp story ratio
    canvas.width = width;
    canvas.height = height;

    // Theme color palettes
    const themes = {
      emerald: {
        bgStart: "#051f19",
        bgEnd: "#0b332a",
        accent: "#d4af37",
        textPrimary: "#f5fdf9",
        textSecondary: "#8fb8ad",
        border: "rgba(212, 175, 55, 0.4)"
      },
      midnight: {
        bgStart: "#060b19",
        bgEnd: "#0d1b38",
        accent: "#60a5fa",
        textPrimary: "#f8fafc",
        textSecondary: "#94a3b8",
        border: "rgba(96, 165, 250, 0.4)"
      },
      ivory: {
        bgStart: "#faf7f2",
        bgEnd: "#f0eae1",
        accent: "#a27b20",
        textPrimary: "#1e2923",
        textSecondary: "#64746d",
        border: "rgba(162, 123, 32, 0.5)"
      },
      gold: {
        bgStart: "#1c1404",
        bgEnd: "#332408",
        accent: "#f5d061",
        textPrimary: "#fffbeb",
        textSecondary: "#d4b359",
        border: "rgba(245, 208, 97, 0.5)"
      }
    };

    const palette = themes[this.theme] || themes.emerald;

    // 1. Draw Background Gradient
    const bgGradient = ctx.createLinearGradient(0, 0, width, height);
    bgGradient.addColorStop(0, palette.bgStart);
    bgGradient.addColorStop(1, palette.bgEnd);
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, width, height);

    // 2. Draw Islamic Decorative Outer Frame
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 4;
    ctx.strokeRect(50, 50, width - 100, height - 100);

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(65, 65, width - 130, height - 130);

    // Corner Ornaments
    this.drawCorner(ctx, 65, 65, palette.accent);
    this.drawCorner(ctx, width - 65, 65, palette.accent, true);
    this.drawCorner(ctx, 65, height - 65, palette.accent, false, true);
    this.drawCorner(ctx, width - 65, height - 65, palette.accent, true, true);

    // 3. Top Header: Brand & Basmalah
    ctx.fillStyle = palette.accent;
    ctx.font = "bold 26px 'Cairo', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("✨ مِيزة • MIZA QURAN AI ✨", width / 2, 140);

    ctx.font = "38px 'Amiri Quran', 'Amiri', serif";
    ctx.fillStyle = palette.accent;
    ctx.fillText("بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ", width / 2, 230);

    // 4. Draw Main Ayah Text (Word wrapped & centered)
    ctx.fillStyle = palette.textPrimary;
    ctx.font = "52px 'Amiri Quran', 'Amiri', serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const formattedAyah = `﴿ ${this.currentAyah.text} ﴾`;
    this.wrapText(ctx, formattedAyah, width / 2, height / 2 - (this.includeTranslation ? 60 : 0), width - 260, 95);

    // 5. English Translation if requested
    if (this.includeTranslation && this.currentAyah.translation) {
      ctx.fillStyle = palette.textSecondary;
      ctx.font = "italic 26px 'Inter', sans-serif";
      ctx.textBaseline = "alphabetic";
      this.wrapText(ctx, `"${this.currentAyah.translation}"`, width / 2, height - 340, width - 280, 42);
    }

    // 6. Footer: Surah Name & Verse Number
    ctx.fillStyle = palette.accent;
    ctx.font = "bold 32px 'Cairo', sans-serif";
    ctx.fillText(`سورة ${this.currentAyah.surahName} • الآية ${this.currentAyah.number}`, width / 2, height - 160);

    ctx.fillStyle = palette.textSecondary;
    ctx.font = "20px 'Cairo', sans-serif";
    ctx.fillText("تمت المشاركة عبر تطبيق ميزان القرآني — Mizan Quran AI", width / 2, height - 110);
  }

  drawCorner(ctx, x, y, color, flipX = false, flipY = false) {
    ctx.save();
    ctx.translate(x, y);
    if (flipX) ctx.scale(-1, 1);
    if (flipY) ctx.scale(1, -1);

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(40, 0);
    ctx.moveTo(0, 15);
    ctx.lineTo(0, 40);
    ctx.stroke();

    ctx.restore();
  }

  wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = text.split(" ");
    let line = "";
    const lines = [];

    for (let n = 0; n < words.length; n++) {
      const testLine = line + words[n] + " ";
      const metrics = ctx.measureText(testLine);
      const testWidth = metrics.width;
      if (testWidth > maxWidth && n > 0) {
        lines.push(line);
        line = words[n] + " ";
      } else {
        line = testLine;
      }
    }
    lines.push(line);

    const startY = y - ((lines.length - 1) * lineHeight) / 2;
    for (let k = 0; k < lines.length; k++) {
      ctx.fillText(lines[k].trim(), x, startY + k * lineHeight);
    }
  }

  downloadCard() {
    const canvas = document.getElementById('card-studio-canvas');
    if (!canvas || !this.currentAyah) return;

    const link = document.createElement('a');
    link.download = `Ayah-${this.currentAyah.surahName}-${this.currentAyah.number}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  async shareCard() {
    const canvas = document.getElementById('card-studio-canvas');
    if (!canvas) return;

    canvas.toBlob(async (blob) => {
      if (navigator.share && blob) {
        const file = new File([blob], `ayah-${Date.now()}.png`, { type: 'image/png' });
        try {
          await navigator.share({
            title: `آية من سورة ${this.currentAyah?.surahName}`,
            text: `﴿ ${this.currentAyah?.text} ﴾ - سورة ${this.currentAyah?.surahName}`,
            files: [file]
          });
        } catch (err) {
          this.downloadCard();
        }
      } else {
        this.downloadCard();
      }
    });
  }
}

window.MizaCardStudio = MizaCardStudio;
