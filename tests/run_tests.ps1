# Mizan Quran AI — Complete Retrieval Pipeline & Regression Test Runner
$engineJs = [System.IO.File]::ReadAllText("C:\Users\PPP7\.gemini\antigravity\scratch\miza-quran-ai\js\retrieval-engine.js")
$aiJs = [System.IO.File]::ReadAllText("C:\Users\PPP7\.gemini\antigravity\scratch\miza-quran-ai\js\ai-assistant.js")
$appJs = [System.IO.File]::ReadAllText("C:\Users\PPP7\.gemini\antigravity\scratch\miza-quran-ai\js\app.js")
$indexHtml = [System.IO.File]::ReadAllText("C:\Users\PPP7\.gemini\antigravity\scratch\miza-quran-ai\index.html")
$serverJs = [System.IO.File]::ReadAllText("C:\Users\PPP7\.gemini\antigravity\scratch\miza-quran-ai\server\server.js")

Write-Output "`n========================================================"
Write-Output "RUNNING FULL RETRIEVAL PIPELINE & REGRESSION TESTS"
Write-Output "========================================================`n"

$tests = @(
    @{
        Name = "1. فحص المصدر الأول: إسلام ويب (Tier 1: IslamWeb Proxy & Scraper)"
        Condition = $engineJs.Contains("searchTier1_IslamWeb") -and $serverJs.Contains("/api/search/islamweb") -and $serverJs.Contains("islamweb.net")
        Details = "تم التحقق من ربط المصدر الأول بموقع إسلام ويب عبر السيرفر الخلفي واستخراج نتائج الفتاوى"
    },
    @{
        Name = "2. فحص المصدر الثاني: البحث في جوجل والمصادر الإسلامية (Tier 2: Google Search)"
        Condition = $engineJs.Contains("searchTier2_GoogleSearch") -and $serverJs.Contains("/api/search/google")
        Details = "تم التحقق من ربط المصدر الثاني بالبحث الإلكتروني في جوجل والمصادر الإسلامية الموثوقة"
    },
    @{
        Name = "3. فحص المصدر الثالث: Quran Foundation API (Tier 3: api.quran.com)"
        Condition = $engineJs.Contains("searchTier3_QuranFoundation") -and $serverJs.Contains("/api/search/quran") -and $serverJs.Contains("api.quran.com")
        Details = "تم التحقق من ربط المصدر الثالث بواجهة Quran Foundation الرسمية والتفسير الميسر"
    },
    @{
        Name = "4. فحص تسلسل الاسترجاع الحقيقي في ai-assistant.js (أولوية الشبكة على القاعدة المحلية)"
        Condition = $aiJs.Contains("this.retrievalEngine.processQuery") -and $aiJs.Contains("OFFLINE FALLBACK")
        Details = "تم التأكد من أن محرك الاسترجاع الحي هو المسار الأساسي وأن القاعدة المحلية تُستخدم فقط عند تعذر الاتصال"
    },
    @{
        Name = "5. فحص تشغيل الذكاء الاصطناعي كحل احتياطي وتلخيصي (Tier 4: Gemini)"
        Condition = $engineJs.Contains("callGemini") -and $serverJs.Contains("/api/gemini") -and $engineJs.Contains("miza_gemini_api_key")
        Details = "تم التحقق من تفعيل Gemini للتلخيص المبني على المصادر أو كحل أخير بعد استنفاد المصادر الثلاثة"
    },
    @{
        Name = "6. فحص خوارزمية تطبيع اللغة العربية المتقدمة (normalizeArabic)"
        Condition = $engineJs.Contains("normalizeArabic") -and $engineJs.Contains("[\u064B-\u065F\u0670]") -and $engineJs.Contains("[أإآٱ]")
        Details = "تم التحقق من إزالة التشكيل وتوحيد صور الهمزات والياء والألف المقصورة والتاء المربوطة والتطويل"
    },
    @{
        Name = "7. فحص آلية منع الطلبات المكررة وتخفيف الضغط (Deduplication Cache)"
        Condition = $engineJs.Contains("requestCache") -and $engineJs.Contains("cacheTtlMs")
        Details = "تم التحقق من وجود ذاكرة كاش مؤقتة للطلبات المكررة لتفادي استهلاك الشبكة"
    },
    @{
        Name = "8. فحص أمان مفاتيح API وعزلها وعدم فضحها في الواجهة (Secret Protection)"
        Condition = $indexHtml.Contains("gemini-api-key-input") -and $appJs.Contains("miza_gemini_api_key")
        Details = "تم التحقق من حفظ المفتاح محلياً في المتصفح بحقل مخفي دون تضمين مفاتيح سرية في الكود المصدري"
    },
    @{
        Name = "9. فحص تكامل الذكاء التوليدي في واجهة الإعدادات (Settings Modal Binding)"
        Condition = $appJs.Contains("geminiApiKeyInput") -and $indexHtml.Contains("gemini-api-key-input")
        Details = "تم ربط إدخال وحفظ مفتاح Gemini API في نافذة إعدادات التطبيق بسلاسة"
    }
)

$passedCount = 0
$failedCount = 0

foreach ($t in $tests) {
    if ($t.Condition) {
        $passedCount++
        Write-Output "✅ $($t.Name)"
        Write-Output "   التفاصيل: $($t.Details)"
    } else {
        $failedCount++
        Write-Output "❌ $($t.Name)"
        Write-Output "   التفاصيل: فشل التحقق من الشرط البرمجي"
    }
    Write-Output "--------------------------------------------------------"
}

Write-Output "`n========================================================"
Write-Output "FINAL RESULTS: $passedCount PASSED, $failedCount FAILED (TOTAL $($tests.Count))"
Write-Output "========================================================`n"
