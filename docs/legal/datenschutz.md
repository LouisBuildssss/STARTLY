# Datenschutzerklärung – Laurive (ENTWURF)

> **Überholt (04.12.2026):** Die gültige Fassung steht jetzt in der App (`src/messages/privacy.ts`, Englisch + Deutsch, Seiten `/privacy` und `/privacy/de`). Dieser Entwurf bleibt nur als Notiz erhalten.

> **Entwurf, nicht veröffentlichen.** Alle Stellen mit `[OFFEN: …]` müssen vor der Veröffentlichung ausgefüllt oder geprüft werden. Dieser Text wurde nicht von einem Anwalt erstellt. Vor dem Start mit deinen Eltern prüfen, am besten zusätzlich mit einem Datenschutz-Generator oder einer Fachperson. Die App braucht später zusätzlich eine englische Fassung.
>
> Annahme für diesen Entwurf: Anmeldung mit **Benutzername + Passwort + Wiederherstellungscodes**, ohne E-Mail.

Stand: [OFFEN: Datum der Veröffentlichung]

## 1. Wer ist verantwortlich?

Verantwortlich für die Datenverarbeitung in dieser App ist:

Louis [OFFEN: Nachname]
[OFFEN: Anschrift – vor Veröffentlichung Pflicht]
E-Mail: [OFFEN: Kontakt-E-Mail]

[OFFEN: Weil der Betreiber minderjährig ist, klären, ob ein Elternteil hier als Verantwortliche Person steht.]

## 2. Das Wichtigste in Kürze

- Laurive speichert nur, was die App zum Funktionieren braucht: dein Konto, deine Ziele, deine Aufgaben und deine Einstellungen.
- Für die Anmeldung brauchst du **keine E-Mail-Adresse**.
- Es gibt **keine Werbung, kein Tracking und keine Analyse-Tools**. Deine Daten werden nicht verkauft.
- Du kannst dein Konto mit allen Daten jederzeit selbst in den Einstellungen löschen und deine Daten exportieren.

## 3. Welche Daten wir verarbeiten und warum

### 3.1 Dein Konto
- **Daten:** Benutzername, Passwort, Wiederherstellungscodes, Zeitzone, deine gewählten Uhrzeiten (Planung, Rückblick), Einstellungen für Erinnerungen.
- Passwort und Wiederherstellungscodes werden **nur als Hash** gespeichert, also so umgewandelt, dass niemand – auch wir nicht – sie wieder auslesen kann. Man kann nur prüfen, ob eine Eingabe stimmt.
- **Zweck:** Damit du dich anmelden kannst und deine Daten nur dir gehören.
- **Rechtsgrundlage:** Art. 6 Abs. 1 lit. b DSGVO (Bereitstellung der App, die du nutzen möchtest).

### 3.2 Deine Ziele, Aufgaben und Rückblicke
- **Daten:** Titel und Uhrzeiten deiner Aufgaben, deine Wochen-, Monats- und Jahresziele, ob etwas erledigt ist, deine Serie (Streak) und Statistik.
- **Zweck:** Das ist der Kern der App.
- **Rechtsgrundlage:** Art. 6 Abs. 1 lit. b DSGVO.

### 3.3 Fragebogen (freiwillig)
- **Daten:** Deine Antworten auf den Fragebogen für Zielvorschläge.
- **Zweck:** Damit die App dir passende Ziele vorschlagen kann. Du kannst den Fragebogen überspringen.
- **Rechtsgrundlage:** Art. 6 Abs. 1 lit. b DSGVO.

### 3.4 Mitteilungen (Push)
- **Daten:** Eine technische Adresse deines Geräts für Mitteilungen („Push-Abo“) mit zugehörigen Schlüsseln, dazu Gerätetyp und Browser.
- **Zweck:** Damit wir dich an deine Aufgaben erinnern können.
- Mitteilungen bekommst du nur, wenn du sie ausdrücklich erlaubst. Du kannst sie jederzeit in den Einstellungen deines Handys oder Browsers wieder ausschalten.
- **Rechtsgrundlage:** Deine Einwilligung, Art. 6 Abs. 1 lit. a DSGVO und § 25 Abs. 1 TDDDG.

### 3.5 Speicherung auf deinem Gerät
Die App speichert auf deinem Gerät, dass du angemeldet bist, und installiert einen „Service Worker“ (ein kleines Hilfsprogramm des Browsers, das Mitteilungen anzeigt). Das ist für die App unbedingt nötig (§ 25 Abs. 2 Nr. 2 TDDDG). Es werden keine Cookies für Werbung oder Tracking verwendet.

### 3.6 KI-Funktionen
[OFFEN: Gilt erst, wenn die KI-Funktionen eingebaut sind. Vorher prüfen: aktuelle Bedingungen und Speicherfristen von Anthropic.]
- Wenn du „Plan my day“ mit KI oder die Zielvorschläge nutzt, schicken wir **den Text, den du eingibst**, die aktuelle Uhrzeit, deine Zeitzone und die Titel deiner Wochenziele bzw. deine Fragebogen-Antworten an den KI-Dienst Anthropic. Deinen Benutzernamen schicken wir nicht mit.
- Die KI macht nur **Vorschläge**. Nichts wird gespeichert, bevor du es bestätigst. Es gibt keine automatisierten Entscheidungen im Sinne von Art. 22 DSGVO.
- Wir zählen, wie oft du die KI am Tag nutzt, um ein Tageslimit einzuhalten.
- Bitte gib in das Textfeld keine sensiblen Informationen ein, z. B. zu Gesundheit.
- **Rechtsgrundlage:** Art. 6 Abs. 1 lit. b DSGVO.

### 3.7 Technische Daten beim Aufruf
- **Daten:** IP-Adresse, Zeitpunkt, aufgerufene Seite, Browser und Betriebssystem. Diese Daten entstehen automatisch bei jedem Aufruf und landen in Protokollen unserer Dienstleister.
- **Zweck:** Damit die App sicher und fehlerfrei läuft und Angriffe erkannt werden können.
- **Rechtsgrundlage:** Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an einem sicheren Betrieb).

## 4. Dienstleister, die Daten für uns verarbeiten

Wir arbeiten mit folgenden Dienstleistern zusammen. Mit ihnen besteht jeweils ein Vertrag zur Auftragsverarbeitung (Art. 28 DSGVO). [OFFEN: Prüfen, dass die Verträge (DPA) bei jedem Dienst gelten bzw. abgeschlossen sind.]

| Dienstleister | Wofür | Wo |
|---|---|---|
| **Supabase** [OFFEN: genaue Firma laut Auftragsverarbeitungsvertrag prüfen] | Datenbank und Anmeldung | Server in Frankfurt (EU). Für Sicherungskopien, Protokolle und Unterauftragnehmer ist eine Übermittlung außerhalb der EU möglich, abgesichert durch EU-Standardvertragsklauseln. |
| **Vercel Inc.**, USA | Stellt die App ins Internet (Hosting) | Weltweit verteiltes Netzwerk. Vercel ist unter dem EU-US Data Privacy Framework zertifiziert. |
| **Push-Dienst deines Geräts** (z. B. Apple, Google, Mozilla, Microsoft – je nach Handy und Browser) | Liefert Mitteilungen aus | Der Inhalt der Mitteilung wird verschlüsselt übertragen. Der Push-Dienst sieht nur die technische Geräteadresse und den Zeitpunkt. |
| **Anthropic PBC**, USA [OFFEN: erst ab KI-Funktion] | KI-Vorschläge | USA. [OFFEN: Übermittlungsgrundlage prüfen.] |

Schriftarten werden direkt von unserem eigenen Server geladen. Es besteht dafür keine Verbindung zu Google.

## 5. Wie lange wir Daten speichern

- **Konto und Inhalte:** Bis du dein Konto löschst. Beim Löschen werden alle deine Daten sofort aus der Datenbank entfernt. [OFFEN: Frist, nach der Sicherungskopien beim Dienstleister überschrieben werden.]
- **Push-Abos:** Bis du dich abmeldest, Mitteilungen ausschaltest oder die Adresse ungültig wird.
- **Technische Protokolle:** Nur kurz, so wie es der jeweilige Dienstleister vorsieht. [OFFEN: Fristen von Vercel und Supabase prüfen.]

## 6. Kinder und Jugendliche

Laurive richtet sich an Jugendliche und junge Erwachsene ab 13 Jahren.

Beim Registrieren bestätigst du, dass du mindestens 13 Jahre alt bist. Bist du jünger als 16, bestätigst du außerdem, dass ein Elternteil oder eine andere sorgeberechtigte Person einverstanden ist, dass du Laurive nutzt. Das ist nötig, weil Jugendliche in Deutschland erst ab 16 selbst in eine Datenverarbeitung einwilligen können (Art. 8 DSGVO), etwa beim Einschalten von Mitteilungen. Wann diese Bestätigung erfolgt ist, speichern wir zusammen mit deinem Konto.

[OFFEN: Mit Eltern bzw. einer Fachperson prüfen, ob diese Lösung (Bestätigung per Häkchen) ausreicht.]

## 7. Deine Rechte

Du hast das Recht auf:
- **Auskunft**, welche Daten wir über dich speichern (Art. 15 DSGVO),
- **Berichtigung** falscher Daten (Art. 16 DSGVO),
- **Löschung** deiner Daten (Art. 17 DSGVO) – direkt in der App unter Settings,
- **Einschränkung** der Verarbeitung (Art. 18 DSGVO),
- **Datenübertragbarkeit** (Art. 20 DSGVO) – Export direkt in der App unter Settings,
- **Widerspruch** gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 21 DSGVO),
- **Widerruf** einer Einwilligung jederzeit mit Wirkung für die Zukunft (Art. 7 Abs. 3 DSGVO), z. B. indem du Mitteilungen ausschaltest.

Schreib uns dafür an die oben genannte E-Mail-Adresse.

Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO), zum Beispiel bei [OFFEN: Datenschutzbehörde des eigenen Bundeslands].

## 8. Musst du Daten angeben?

Für ein Konto brauchen wir einen Benutzernamen und ein Passwort. Ohne sie kannst du die App nicht nutzen. Alles andere (Ziele, Fragebogen, Mitteilungen, KI) ist freiwillig.

## 9. Sicherheit

- Alle Verbindungen sind verschlüsselt (HTTPS).
- Passwörter und Wiederherstellungscodes werden nur als Hash gespeichert.
- In der Datenbank gilt die Regel, dass jedes Konto nur seine eigenen Daten sehen kann (Row Level Security).

## 10. Änderungen

Wenn sich die App ändert, passen wir diese Datenschutzerklärung an. Es gilt immer die aktuelle Fassung in der App.
