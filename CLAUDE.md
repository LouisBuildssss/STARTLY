@AGENTS.md

# Startly – Hinweise für Claude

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
- Nächstes: Phase 1 (Login mit Benutzername, Today-Bildschirm, Aufgaben, Tabellen + RLS) – erst nach Louis' OK.
- Louis hat wenig Geduld mit langen Texten und geratenen Klick-Anleitungen: kurz und konkret erklären. Wenn unklar ist, wie eine Webseite bei ihm aussieht, das ehrlich sagen und lieber einen sicheren Weg wählen.
