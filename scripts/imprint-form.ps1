# Fenster zum Eintragen der Impressum-Angaben (Name, Anschrift, Kontakt).
# Speichert sie in .env.local (wird nie auf GitHub hochgeladen).
# Danach traegt `node scripts/push-env.mjs` sie bei Vercel ein - ohne sie anzuzeigen.
# Aufruf: powershell -ExecutionPolicy Bypass -File scripts\imprint-form.ps1
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$project = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $project '.env.local'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# Vorhandene Werte laden, damit man spaeter auch nur etwas aendern kann.
$existing = @{}
if (Test-Path $envFile) {
  foreach ($line in [System.IO.File]::ReadAllLines($envFile, $utf8)) {
    if ($line -match '^(IMPRINT_[A-Z_]+)=(.*)$') { $existing[$matches[1]] = $matches[2] }
  }
}

$fields = @(
  @{ Key = 'IMPRINT_NAME';    Label = 'Vor- und Nachname';         Required = $true },
  @{ Key = 'IMPRINT_STREET';  Label = 'Strasse und Hausnummer (freiwillig)'; Required = $false },
  @{ Key = 'IMPRINT_CITY';    Label = 'PLZ und Ort (freiwillig)';            Required = $false },
  @{ Key = 'IMPRINT_COUNTRY'; Label = 'Land';                      Required = $true; Default = 'Deutschland' },
  @{ Key = 'IMPRINT_EMAIL';   Label = 'E-Mail-Adresse';            Required = $true },
  @{ Key = 'IMPRINT_PHONE';   Label = 'Telefon (freiwillig)';      Required = $false }
)

$form = New-Object System.Windows.Forms.Form
$form.Text = 'Laurive - Impressum'
$form.Size = New-Object System.Drawing.Size(500, 520)
$form.StartPosition = 'CenterScreen'
$form.TopMost = $true
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.Font = New-Object System.Drawing.Font('Segoe UI', 10)

$intro = New-Object System.Windows.Forms.Label
$intro.Text = "Diese Angaben erscheinen spaeter oeffentlich im Impressum der App.`nClaude sieht sie nicht."
$intro.Location = New-Object System.Drawing.Point(16, 12)
$intro.Size = New-Object System.Drawing.Size(460, 44)
$form.Controls.Add($intro)

$boxes = @{}
$y = 62
foreach ($f in $fields) {
  $label = New-Object System.Windows.Forms.Label
  $label.Text = $f.Label
  $label.Location = New-Object System.Drawing.Point(16, $y)
  $label.Size = New-Object System.Drawing.Size(450, 22)
  $form.Controls.Add($label)

  $box = New-Object System.Windows.Forms.TextBox
  $box.Location = New-Object System.Drawing.Point(16, ($y + 22))
  $box.Size = New-Object System.Drawing.Size(450, 28)
  if ($existing.ContainsKey($f.Key)) { $box.Text = $existing[$f.Key] }
  elseif ($f.Default) { $box.Text = $f.Default }
  $form.Controls.Add($box)
  $boxes[$f.Key] = $box
  $y += 60
}

$ok = New-Object System.Windows.Forms.Button
$ok.Text = 'Speichern'
$ok.Location = New-Object System.Drawing.Point(356, ($y + 6))
$ok.Size = New-Object System.Drawing.Size(110, 36)
$form.Controls.Add($ok)
$form.AcceptButton = $ok

$ok.Add_Click({
  foreach ($f in $fields) {
    $value = $boxes[$f.Key].Text.Trim()
    if ($f.Required -and -not $value) {
      [System.Windows.Forms.MessageBox]::Show("Bitte fuelle aus: $($f.Label)", 'Laurive') | Out-Null
      return
    }
  }
  if ($boxes['IMPRINT_EMAIL'].Text.Trim() -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$') {
    [System.Windows.Forms.MessageBox]::Show('Die E-Mail-Adresse sieht nicht richtig aus.', 'Laurive') | Out-Null
    return
  }

  # Alte IMPRINT_-Zeilen entfernen, alles andere in .env.local bleibt unveraendert.
  $lines = New-Object System.Collections.Generic.List[string]
  if (Test-Path $envFile) {
    foreach ($line in [System.IO.File]::ReadAllLines($envFile, $utf8)) {
      if ($line -notmatch '^IMPRINT_[A-Z_]+=') { $lines.Add($line) }
    }
  }
  while ($lines.Count -gt 0 -and $lines[$lines.Count - 1].Trim() -eq '') { $lines.RemoveAt($lines.Count - 1) }
  $lines.Add('')
  $lines.Add('# Impressum (eingetragen mit scripts/imprint-form.ps1)')
  foreach ($f in $fields) {
    $value = $boxes[$f.Key].Text.Trim() -replace '[\r\n]', ' '
    if ($value) { $lines.Add("$($f.Key)=$value") }
  }
  [System.IO.File]::WriteAllText($envFile, ($lines -join "`r`n") + "`r`n", $utf8)

  [System.Windows.Forms.MessageBox]::Show("Gespeichert!`nSchreib Claude jetzt einfach: fertig", 'Laurive') | Out-Null
  $form.Close()
})

$form.Add_Shown({ $form.Activate(); $boxes['IMPRINT_NAME'].Focus() })
[void]$form.ShowDialog()
