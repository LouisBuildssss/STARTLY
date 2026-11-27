# Bauplan: Produktivitäts-App (Arbeitstitel „Startly“ – Name ist ein Platzhalter)

## 0. Anweisungen an Claude Code – bitte zuerst lesen

Du baust diese App zusammen mit Louis. Louis ist Anfänger im Programmieren.

**Arbeitsregeln:**
1. **Baue Phase für Phase** (siehe Abschnitt 7). Nach jeder Phase **stoppst du**, erklärst Louis in einfacher Alltagssprache, was du gebaut hast, und gibst ihm eine kurze Test-Checkliste. Erst nach seinem OK beginnst du die nächste Phase.
2. **Erkläre jeden Fachbegriff** beim ersten Auftauchen in einfacher Sprache mit einem Beispiel (z. B. „Datenbank = ein Ort im Internet, an dem die App sich alles merkt, z. B. deine Aufgaben“). Setze kein Wissen voraus.
3. **Sei ehrlich und kritisch.** Wenn Louis etwas vorschlägt, das technisch schlecht, teuer oder unsicher ist, sag es klar und erkläre warum. Nicht einfach alles umsetzen.
4. **Keine Geheimnisse im Code.** API-Schlüssel und Passwörter kommen nur in eine `.env`-Datei, die nicht auf GitHub landet. Erkläre Louis, was das ist und warum.
5. **Git:** Am Ende jeder Phase ein Commit mit klarer Beschreibung.
6. Wenn du dir bei einer technischen Angabe in diesem Plan nicht sicher bist, ob sie noch aktuell ist (z. B. Limits von kostenlosen Diensten), prüfe es und sag Louis Bescheid, statt zu raten.
7. Wenn Louis ein Konto anlegen oder etwas bezahlen muss (z. B. KI-Schlüssel), sag es ihm vorher und erkläre wofür.

---

## 1. Worum es geht

**Ein Satz:** Eine App, in der man jeden Tag seine Ziele einträgt oder einspricht, jeder Aufgabe eine feste Uhrzeit gibt – und die App erinnert so lange nach, bis die Aufgabe wirklich abgehakt ist.

**Zielgruppe:** Schüler und junge Leute (ca. 13–20), die viel aufschieben. International → **App-Oberfläche auf Englisch**. Texte zentral ablegen, damit später weitere Sprachen (z. B. Deutsch) leicht ergänzt werden können.

**Das Besondere (Unterschied zu normalen To-do-Apps):**
- Erinnerungen **haken nach**, bis man abhakt (Wegwischen allein reicht nicht).
- Ziele hängen zusammen: Jahresziel → Monatsziel → Wochenziele → Tagesaufgaben.
- Morgens einfach drauflosreden/-schreiben, die KI macht daraus einen Plan.
- Wer keine Ideen hat, bekommt per Fragebogen persönliche Zielvorschläge.

**Wichtige Designregel:** Die App muss **übersichtlich und schnell** sein. Tagesplanung in unter 60 Sekunden. Lieber weniger Knöpfe als zu viele.

---

## 2. Technik (Tech-Stack)

Die App wird eine **PWA** (Progressive Web App): eine Web-App, die man über „Zum Home-Bildschirm hinzufügen“ installiert und die dann wie eine normale App aussieht. Funktioniert auf iPhone und Android und lässt sich auf Mac und Windows entwickeln.

| Teil | Wahl | Wofür (einfach erklärt) |
|---|---|---|
| Framework | **Next.js** (React) mit **TypeScript** | Baukasten für die App-Oberfläche und Server-Funktionen |
| Styling | **Tailwind CSS** | Schnelles, sauberes Design |
| Datenbank + Login | **Supabase** (kostenloser Plan) | Speichert Nutzer, Ziele, Aufgaben; kümmert sich um Anmeldung |
| Hosting | **Vercel** (kostenloser Plan) | Stellt die App ins Internet |
| Mitteilungen | **Web Push** mit Bibliothek `web-push` + VAPID-Schlüssel | Schickt Erinnerungen aufs Handy |
| Zeitgesteuerte Jobs | **Supabase Cron** (pg_cron), jede Minute → ruft eine Edge Function / API-Route auf | „Wecker“ auf dem Server, der jede Minute prüft, wer erinnert werden muss. Hinweis: Vercels kostenloser Cron läuft nicht minütlich – prüfen und Alternative wählen (z. B. Supabase Cron oder cron-job.org). |
| KI | **Claude API** (Anthropic), nur serverseitig | Sortiert eingesprochene Ziele, macht Zielvorschläge |

**Zeitzonen:** Jeder Nutzer hat eine gespeicherte Zeitzone. Zeiten intern in UTC speichern, in der Oberfläche in Ortszeit anzeigen.

---

## 3. Bildschirme

Untere Navigation mit maximal 4 Tabs: **Today · Goals · Review · Settings**

1. **Onboarding** (beim ersten Start)
   - Kurz erklären, was die App macht (max. 3 Bildschirme).
   - Anmeldung mit **Benutzername + Passwort**, keine E-Mail nötig (Entscheidung vom 27.11.2026, siehe unten).
   - Nach der Registrierung einmalig **Wiederherstellungscodes** anzeigen (z. B. 8 Stück, kopieren/herunterladen). Nutzer muss bestätigen, dass er sie gespeichert hat.
   - Passwort vergessen → mit einem Wiederherstellungscode ein neues Passwort setzen. Jeder Code funktioniert nur einmal.
   - *Warum keine E-Mail:* Supabase verschickt ohne eigenen Mail-Dienst nur ca. 2 E-Mails/Stunde (nur zum Testen). Ein eigener Mail-Dienst bräuchte meist eine Domain (Kosten). Login-Links öffnen sich auf dem iPhone in Safari statt in der installierten App. Außerdem: weniger Daten = besser für junge Nutzer. Eine E-Mail kann später optional dazukommen.
   - *Technisch:* Supabase Auth braucht intern eine E-Mail → aus dem Benutzernamen eine Platzhalter-Adresse erzeugen, „Confirm email“ ausschalten. Codes nur als Hash speichern, Versuche begrenzen, Zurücksetzen nur über eine Server-Funktion.
   - Zeitzone automatisch erkennen.
   - Uhrzeit für die tägliche Planung wählen (Standard 07:00, frei einstellbar – manche planen lieber abends für den nächsten Tag).
   - **Installations-Anleitung**: Schritt für Schritt zeigen, wie man die App zum Home-Bildschirm hinzufügt (iPhone: Teilen → „Zum Home-Bildschirm“) – auf dem iPhone funktionieren Mitteilungen **nur** so. Plattform erkennen und passende Anleitung zeigen.
   - Mitteilungen erlauben (erst fragen, wenn der Nutzer verstanden hat, wofür).
   - Optional: Fragebogen für Zielvorschläge (Phase 5).

2. **Today** (Hauptbildschirm)
   - Liste der heutigen Aufgaben, sortiert nach Uhrzeit, mit Checkbox.
   - Oben: aktuelles Wochenziel und Monatsziel klein sichtbar.
   - Großer Knopf **„Plan my day“** → Planungsbildschirm.
   - Erledigte Aufgaben ausgegraut nach unten.

3. **Plan my day** (Planung)
   - Großes Textfeld: „What do you want to get done today?“
   - Nutzer kann tippen oder mit der **Diktierfunktion der Handy-Tastatur** einsprechen (kostet nichts). Optional eigener Mikrofon-Knopf über die Web Speech API, wo verfügbar.
   - Phase 1: Aufgaben einzeln mit Titel + Uhrzeit eintragen.
   - Phase 4: KI wandelt Freitext in Aufgabenliste mit vorgeschlagenen Uhrzeiten um → Nutzer prüft, ändert, bestätigt.
   - Jede Aufgabe kann optional einem Wochenziel zugeordnet werden.

4. **Goals**
   - Drei Bereiche: **This week** · **This month** · **This year (optional)**.
   - Wochenziele: 1–5 Stück. Monatsziel: genau 1 großes. Jahresziel: optional, 1 Stück.
   - Ziele können einander zugeordnet werden (Wochenziel gehört zu Monatsziel usw.).
   - Fortschritt anzeigen (z. B. „3 von 5 Wochenzielen erledigt“).

5. **Weekly planning** (sonntags)
   - Sonntag zur Planungszeit: Mitteilung „Plan your week“.
   - Rückblick auf letzte Woche (was geschafft, was nicht) → neue Wochenziele festlegen.
   - Am 1. eines Monats bzw. am ersten Sonntag: zusätzlich Monatsziel festlegen/prüfen.

6. **Review** (Abend-Rückblick)
   - Abends (Uhrzeit einstellbar, Standard 20:00): Mitteilung „How did today go?“
   - Zeigt: erledigt / nicht erledigt. Nicht erledigte Aufgaben: „Move to tomorrow“ oder „Drop“.
   - **Serie (Streak):** Anzahl Tage am Stück, an denen der Nutzer geplant und mindestens X % erledigt hat.
   - Einfache Statistik der letzten 7 Tage.

7. **Settings**
   - Planungszeit, Rückblick-Zeit, Zeitzone.
   - Nachhaken: Abstand (Standard 10 Min) und maximale Anzahl (Standard 3).
   - Mitteilungen testen („Send test notification“).
   - Passwort ändern; neue Wiederherstellungscodes erzeugen (alte werden ungültig).
   - Konto löschen + alle Daten löschen; Daten exportieren.
   - Datenschutzerklärung und Impressum (Platzhalter-Seiten, Inhalt klärt Louis vor Veröffentlichung).

---

## 4. Erinnerungs-Logik (das Herzstück)

**Aufgaben-Erinnerung mit Nachhaken:**
- Zur festgelegten Uhrzeit: Push „⏰ [Aufgabe] – time to start!“
- Ist die Aufgabe nach X Minuten (Standard 10) noch offen → erneute Erinnerung, Text leicht variieren („Still open: …“, „Last reminder: …“).
- Maximal N Erinnerungen (Standard 3), dann Schluss.
- Sobald abgehakt → keine weiteren Erinnerungen.
- Tippen auf die Mitteilung öffnet direkt diese Aufgabe in der App mit großem „Done ✓“-Knopf.
- Wo unterstützt (v. a. Android): Knöpfe in der Mitteilung „Done“ und „Remind me in 15 min“. Auf dem iPhone werden solche Knöpfe bei Web-Apps vermutlich nicht unterstützt → dort nur Antippen. Prüfen und sauber abfangen.

**App-Symbol-Zahl (Badge):** Anzahl offener Aufgaben von heute am App-Symbol anzeigen (Badging API, wo unterstützt).

**Weitere Mitteilungen:** tägliche Planungs-Erinnerung, Sonntag Wochenplanung, Monatsanfang Monatsziel, abends Rückblick.

**Server-Ablauf (jede Minute):**
1. Finde Aufgaben mit `status = open`, `scheduled_at <= jetzt`, `reminders_sent < max` und (`last_reminded_at` leer oder älter als Abstand).
2. Sende Push an alle Geräte des Nutzers, erhöhe `reminders_sent`, setze `last_reminded_at`.
3. Ungültige Push-Abos (Fehler 404/410) löschen.
4. Planungs-/Wochen-/Rückblick-Mitteilungen nach Nutzer-Ortszeit verschicken (jeweils nur einmal pro Tag/Woche – merken, dass sie gesendet wurden).

---

## 5. Datenmodell (Datenbank-Tabellen)

Alle Tabellen mit **Row Level Security** (Regel: jeder Nutzer sieht nur seine eigenen Daten) – Louis erklären, was das ist und warum es wichtig ist.

- **profiles**: id (= Nutzer-ID), username (eindeutig, Kleinbuchstaben), timezone, planning_time, review_time, nag_interval_minutes (10), nag_max (3), onboarding_done, created_at
- **goals**: id, user_id, level (`year` | `month` | `week`), title, period_start (Datum), parent_goal_id (optional), status (`active` | `done` | `dropped`), created_at
- **tasks**: id, user_id, title, scheduled_at (Zeitpunkt, UTC), goal_id (optional), status (`open` | `done` | `dropped`), reminders_sent (0), last_reminded_at, done_at, created_at
- **push_subscriptions**: id, user_id, endpoint, keys (p256dh, auth), device_info, created_at
- **notification_log**: id, user_id, type (`planning` | `weekly` | `monthly` | `review`), sent_for_date – verhindert doppelte Mitteilungen
- **questionnaire_answers**: id, user_id, answers (JSON), created_at
- **ai_usage**: id, user_id, date, count – für Tageslimit bei KI-Anfragen
- **recovery_codes**: id, user_id, code_hash, used_at (leer = noch gültig), created_at – nie im Klartext speichern; Nutzer darf seine Codes nicht direkt lesen, Prüfung nur auf dem Server

---

## 6. KI-Funktionen (Phase 4 und 5)

**Grundregeln:**
- KI-Aufrufe **nur auf dem Server**, nie im Browser (sonst wäre der Schlüssel öffentlich).
- **Tageslimit pro Nutzer** (z. B. 10 KI-Anfragen/Tag), weil jede Anfrage Geld kostet. Louis erklären, wie viel ungefähr.
- KI-Antworten immer als **strukturiertes JSON** anfordern und prüfen (validieren), bevor sie gespeichert werden.
- Nutzer bestätigt immer, bevor KI-Vorschläge übernommen werden.

**A) Einsprechen → Plan:**
- Eingabe: Freitext des Nutzers + aktuelle Uhrzeit + Zeitzone + aktuelle Wochenziele.
- Ausgabe: Liste von Aufgaben `{ title, suggested_time, goal_id | null }`. Ungenaue Angaben („nach der Schule“) sinnvoll deuten, Uhrzeiten nicht in der Vergangenheit.

**B) Fragebogen → Zielvorschläge:**
- 6–8 kurze Fragen, z. B.:
  - What do you want to get better at right now? (school, fitness, a skill, a project, …)
  - Which productive thing do you avoid the most?
  - What distracts you the most? (phone, games, social media, friends, …)
  - When do you have the most energy? (morning / afternoon / evening)
  - How much free time do you have on a normal school day?
  - What would make this month a win for you?
- Ausgabe: 1 Monatsziel-Vorschlag + 3 Wochenziel-Vorschläge + 3 Beispiel-Tagesaufgaben. **Konkret und klein**, keine allgemeinen Sprüche („be more productive“ ist verboten, „study 20 min of math after school“ ist gut).
- Nutzer kann Vorschläge übernehmen, ändern oder neu generieren.

**Sicherheit:** Inhalte altersgerecht halten (Zielgruppe teils minderjährig). Keine Gesundheits-, Diät- oder Abnehmziele mit Zahlenvorgaben vorschlagen.

---

## 7. Bau-Phasen (in dieser Reihenfolge, nach jeder Phase stoppen)

### Phase 0 – Projekt aufsetzen
- Next.js + TypeScript + Tailwind, Git-Repo, Ordnerstruktur erklären.
- Supabase-Projekt verbinden, `.env` anlegen (Louis anleiten).
- Erste Version auf Vercel veröffentlichen („Hello world“).
- **Fertig, wenn:** Louis die App unter einer echten Internet-Adresse auf dem Handy öffnen kann.

### Phase 1 – Konten und Tagesaufgaben
- Registrierung und Anmeldung mit Benutzername + Passwort, Wiederherstellungscodes (erzeugen, anzeigen, Passwort damit zurücksetzen). Profil mit Zeitzone und Planungszeit.
- Today-Bildschirm, Aufgaben mit Uhrzeit anlegen, bearbeiten, abhaken, löschen.
- Datenbank-Tabellen + Row Level Security.
- **Fertig, wenn:** Louis sich anmelden, Aufgaben anlegen und abhaken kann und ein zweites Testkonto die Aufgaben nicht sieht. Außerdem: Mit einem Wiederherstellungscode lässt sich ein neues Passwort setzen, und derselbe Code funktioniert danach nicht mehr.

### Phase 2 – PWA und Erinnerungen mit Nachhaken
- Manifest, App-Symbol, Service Worker, Installations-Anleitung im Onboarding.
- Push-Abo speichern, Test-Mitteilung in Settings.
- Minütlicher Server-Job mit Nachhaken-Logik (Abschnitt 4), Badge.
- **Fertig, wenn:** Die installierte App auf Louis' Handy zur Uhrzeit erinnert, nach 10 Min erneut erinnert, nach dem Abhaken still ist und nach 3 Erinnerungen aufhört.

### Phase 3 – Ziele, Wochenplanung, Rückblick
- Goals-Bildschirm (Woche/Monat/Jahr optional), Ziele verknüpfen.
- Sonntags-Planung, Monatsziel-Abfrage, Abend-Rückblick, Streak, 7-Tage-Statistik.
- Planungs-, Wochen- und Rückblick-Mitteilungen.
- **Fertig, wenn:** Eine komplette Woche (mit verstellten Testdaten) einmal durchgespielt funktioniert.

### Phase 4 – Einsprechen mit KI
- „Plan my day“ mit Freitext/Diktat → KI → Bestätigen.
- Tageslimit, Fehlerbehandlung (KI nicht erreichbar → normal manuell eintragen).
- **Fertig, wenn:** Ein gesprochener Satz wie „math homework after school, gym at 6, call grandma in the evening“ zu drei sinnvollen Aufgaben mit Uhrzeiten wird.

### Phase 5 – Fragebogen und Zielvorschläge
- Fragebogen (im Onboarding überspringbar, später in Goals erreichbar), KI-Vorschläge, Übernehmen/Ändern/Neu.
- **Fertig, wenn:** Ein Test-Fragebogen konkrete, kleine, altersgerechte Vorschläge liefert.

### Phase 6 – Feinschliff
- Dark Mode, leere Zustände („No tasks yet – plan your day!“), Ladeanzeigen, Fehlermeldungen in einfacher Sprache.
- Konto/Daten löschen, Datenexport, Platzhalter für Datenschutz und Impressum.
- Auf verschiedenen Handys testen (iPhone + Android), Liste bekannter Einschränkungen für Louis.
- **Fertig, wenn:** Louis die App 3 Tage selbst im Alltag benutzt hat und die gefundenen Fehler behoben sind.

---

## 8. Bekannte Grenzen (ehrlich festgehalten)

- Mitteilungen lassen sich **nicht unwegwischbar** machen (iPhone nie, Android seit Version 14 nicht mehr zuverlässig). Lösung ist das Nachhaken.
- Auf dem iPhone funktionieren Push-Mitteilungen nur, wenn die App zum Home-Bildschirm hinzugefügt wurde (und mit aktuellem iOS).
- Ein echter „Wecker-Modus“ (klingelt auch bei Stummschaltung) ginge nur mit einer nativen iPhone-App (AlarmKit, iOS 26+) – nicht Teil dieses Plans, eventuell später.
- KI-Funktionen verursachen laufende Kosten.
- Vor einer öffentlichen Veröffentlichung müssen Datenschutzerklärung und Impressum mit Louis' Eltern geklärt werden (Louis ist minderjährig; die App verarbeitet Daten von teils minderjährigen Nutzern).
