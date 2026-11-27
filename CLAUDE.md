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
- Phase 0: Projekt lokal fertig. Offen: GitHub-Repo, Supabase-Projekt, Vercel-Deployment (braucht Louis' Konten).
