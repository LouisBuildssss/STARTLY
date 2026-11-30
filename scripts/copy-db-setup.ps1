# Kopiert die vorbereitete Datenbank-Einrichtung in die Zwischenablage,
# damit man sie in Supabase einfach mit Strg+V einfügen kann.
$file = Join-Path $PSScriptRoot "..\.env.setup.sql"
Get-Content -Raw -Encoding UTF8 $file | Set-Clipboard
Write-Host ""
Write-Host "Fertig! Der Datenbank-Code ist jetzt in deiner Zwischenablage." -ForegroundColor Green
Write-Host "Jetzt in Supabase im SQL Editor mit Strg+V einfuegen und auf Run klicken."
