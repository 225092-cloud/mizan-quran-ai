$files = @(
    "C:\Users\PPP7\.gemini\antigravity\scratch\miza-quran-ai\js\retrieval-engine.js",
    "C:\Users\PPP7\.gemini\antigravity\scratch\miza-quran-ai\js\ai-assistant.js",
    "C:\Users\PPP7\.gemini\antigravity\scratch\miza-quran-ai\js\app.js"
)

foreach ($f in $files) {
    $c = [System.IO.File]::ReadAllText($f)
    $o1 = 0; $c1 = 0; $o2 = 0; $c2 = 0; $o3 = 0; $c3 = 0
    foreach ($char in $c.ToCharArray()) {
        if ($char -eq '{') { $o1++ } elseif ($char -eq '}') { $c1++ }
        elseif ($char -eq '(') { $o2++ } elseif ($char -eq ')') { $c2++ }
        elseif ($char -eq '[') { $o3++ } elseif ($char -eq ']') { $c3++ }
    }
    Write-Output "File: $([System.IO.Path]::GetFileName($f))"
    Write-Output "   Curlies: $o1 / $c1"
    Write-Output "   Parens:  $o2 / $c2"
    Write-Output "   Square:  $o3 / $c3"
    if ($o1 -eq $c1 -and $o2 -eq $c2 -and $o3 -eq $c3) {
        Write-Output "   STATUS: PERFECTLY BALANCED"
    } else {
        Write-Output "   STATUS: MISMATCH DETECTED"
    }
}
