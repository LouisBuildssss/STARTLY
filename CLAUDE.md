@AGENTS.md

# Laurive – Hinweise für Claude

- Der komplette Bauplan steht in `docs/bauplan.md`. Abschnitt 0 (Arbeitsregeln) gilt immer.
- Louis ist Anfänger: auf Deutsch, in Alltagssprache erklären, jeden Fachbegriff beim ersten Auftauchen mit Beispiel erklären.
- Phase für Phase bauen. Nach jeder Phase stoppen, erklären, Test-Checkliste geben, auf Louis' OK warten. Commit am Ende jeder Phase.
- App-Oberfläche auf Englisch. Alle sichtbaren Texte in `src/messages/en.ts`, nie direkt in Komponenten.
- Geheimnisse nur in `.env.local` (ignoriert von Git). `.env.example` ist die Vorlage ohne echte Werte.
- Supabase: Pakete `@supabase/ssr` + `@supabase/supabase-js`, Variablen `NEXT_PUBLIC_SUPABASE_URL` und `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Session-Refresh in Next.js 16 heißt `proxy.ts`, nicht `middleware.ts`.
- Next.js 16 mit `cacheComponents: true` – vor neuem Code die Doku in `node_modules/next/dist/docs/` lesen.
- Vercel Hobby: Cron nur 1×/Tag → minütlicher Erinnerungs-Job braucht Supabase Cron (pg_cron) o. Ä.
- Login: Benutzername + Passwort + Wiederherstellungscodes, KEINE E-Mail (Entscheidung 27.11.2026, Details in `docs/bauplan.md` Abschnitt 3).
- Rechtstexte als Entwürfe in `docs/legal/` (Platzhalter `[OFFEN: …]`). Louis' Wohnadresse auf seinen Wunsch vorerst weglassen.

## Stand
- Phase 0 fertig (27.11.2026): GitHub-Repo `LouisBuildssss/STARTLY` (privat, Branch `main`), Supabase-Projekt `qsbbkaqwteyfwrzkkvgm` (Frankfurt), Vercel verbunden (baut bei jedem Push automatisch neu). Startseite zeigt online „Database: Connected“.
- Louis hat am 27.11.2026 entschieden: alle Phasen ohne Zwischenstopp durchbauen, nur anhalten, wenn seine Hilfe nötig ist.
- Phasen 1–6 als Code fertig (Commit 0e8c22d). Vercel-Projekt `condi-track/startly`, URL https://startly-two.vercel.app, lokal verlinkt (`.vercel/`), Vercel-CLI eingeloggt.
- Bei Vercel (Production) gesetzt: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_SUBJECT, VAPID_PRIVATE_KEY (secret), CRON_SECRET (secret).
- 30.11.2026: Datenbank eingerichtet (Migration ist idempotent, Wecker-Job `startly-tick` jede Minute via pg_cron/pg_net, Secret im Vault `startly_cron_secret`). Auth: Selbst-Registrierung aus, Autoconfirm an, Passwort min. 8. `SUPABASE_SECRET_KEY` lokal + Vercel. 29 automatische Tests + UI-Durchlauf bestanden.
- DB-Änderungen ausführen: `node scripts/prepare-db-setup.mjs` baut `.env.setup.sql` (Migration + Wecker, mit Secret, gitignored). Louis' SQL-Editor-Weg war sehr mühsam (Code wurde doppelt eingefügt). Besser über die Supabase Management API mit einem Zugangsschlüssel von Louis.
- Design (30.11.2026, von Louis gewählt): „Mist Gray + Midnight Blue“, ruhiger Premium-Look ohne Emojis. Farben NUR über die Tokens aus `src/app/globals.css` (`bg-canvas`, `bg-card`, `bg-subtle`, `border-line`, `text-ink`, `text-ink-soft`, `text-ink-faint`, `bg-primary`/`text-on-primary`, `bg-tint`, `bg-warn`, `text-danger`) – keine Tailwind-Standardfarben. Überschriften mit `<Display>` (Instrument Serif), Text Inter. Eingabefelder: `inputClass` bzw. `inputBase` + eigene Größe.
- Vercel hat bei vielen automatischen Abfragen eine „Security Checkpoint“-Seite (403) für unsere IP gezeigt; echte Browser und der Supabase-Wecker kommen durch. Online-Prüfungen deshalb sparsam, lieber `npx vercel logs requests`.
- Alter (01.12.2026, Louis' Entscheidung): Mindestalter 13; unter 16 bestätigt man per Häkchen das Einverständnis der Eltern. Server verlangt `ageConfirmed: true`, Zeitpunkt steht in `user_metadata.age_confirmed_at`.
- Name (02.12.2026, Louis' Entscheidung): Die App heißt **Laurive** (Lorbeer + „arrive“), nicht mehr „Startly“. Vorher in DPMA (DE/EU/IR), EUIPO, App Store und Web geprüft: frei; laurive.app und laurive.de waren frei (nicht gekauft); US-Register nicht geprüft. Louis mag cleane, edle Namen (Luxus + Leistung), keine harten oder verspielten. Absichtlich NICHT umbenannt, weil Funktion dran hängt: Pseudo-E-Mail-Domain `users.startly.invalid`, Hash-Präfix `startly-recovery:`, Cron-Job `startly-tick`, Vault-Secret `startly_cron_secret`. Ordner, GitHub-Repo, Vercel-Projekt/URL heißen auch noch „startly“ (Domain-Wechsel erst mit eigener Domain, dann Neuinstallation der PWA und neue Push-Abos nötig). Namens-Recherche: TMview und WIPO sperren nach vielen Abfragen; EUIPO eSearch (mit `?r=N` vor `#` zum Neuladen) und DPMAregister funktionieren.
- Impressum (03.12.2026): Angaben stehen NICHT im Code, sondern in Umgebungsvariablen `IMPRINT_NAME/STREET/CITY/COUNTRY/EMAIL/PHONE` (lokal `.env.local`, online Vercel, Typ secret). Louis trägt sie selbst über `scripts/imprint-form.ps1` ein (Claude soll sie nicht sehen – nie `.env.local` ausgeben, Impressum-Seite nicht per Text/Screenshot auslesen). Danach `node scripts/push-env.mjs IMPRINT_NAME:secret …` und neu deployen. Louis hat entschieden, die Anschrift vorerst auf eigenes Risiko wegzulassen (Name, Land, E-Mail sind eingetragen).
- Datenschutzerklärung (04.12.2026): gültige Fassung in `src/messages/privacy.ts` (EN + DE, Seiten `/privacy` und `/privacy/de`), Verantwortlicher aus den Impressum-Variablen. KI/Anthropic steht absichtlich NICHT drin – vor dem Einschalten der KI ergänzen. AVV (Art. 28): Vercel-DPA hat Louis mit den Nutzungsbedingungen akzeptiert; Supabase-DPA ist laut supabase.com/legal/dpa Teil der Terms of Service (geprüft 04.12.2026), gilt fürs Konto, nicht pro Projekt. Versuchs-Zähler (`rate_limits`) speichern nur noch HMAC-Fingerabdrücke, der Wecker löscht stündlich alles älter als 1 Tag.
- Geld (03.12.2026): Start kostenlos. KI-Pro-Abo erst später, dann Eltern (Gewerbe, Steuern), Vercel Pro nötig (Hobby ist nicht-kommerziell).
- Noch offen: Test auf Louis' iPhone (installieren, Mitteilungen), KI braucht `ANTHROPIC_API_KEY` (18+, Eltern), Rechtstexte vor Veröffentlichung.
- Achtung PowerShell 5.1: Dateien nie mit Get-Content/Set-Content umschreiben (zerstört Umlaute, setzt BOM) – immer Edit-Tool benutzen.
- Louis hat wenig Geduld mit langen Texten und geratenen Klick-Anleitungen: kurz und konkret erklären. Wenn unklar ist, wie eine Webseite bei ihm aussieht, das ehrlich sagen und lieber einen sicheren Weg wählen.
