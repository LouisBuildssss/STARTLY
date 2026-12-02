# Laurive

Plan your day. Get reminded until it's done.
(Früherer Arbeitstitel: „Startly“. Interne Namen wie der Ordner, das GitHub-Repo, die Vercel-Adresse und einige Datenbank-Kennungen heißen noch so.)

## App auf dem eigenen PC starten

```powershell
npm run dev
```

Dann im Browser öffnen: http://localhost:3000

`localhost` bedeutet „dieser Computer“. Die App läuft dann nur bei dir, niemand sonst sieht sie.
Beenden mit `Strg + C` im Terminal.

## Was liegt wo? (Ordnerstruktur)

| Ordner/Datei | Was ist das? |
|---|---|
| `src/app/` | Die Seiten der App. `page.tsx` = Startseite, `layout.tsx` = Rahmen um alle Seiten. |
| `src/components/` | Wiederverwendbare Bausteine, z. B. eine Aufgaben-Zeile oder ein Knopf. |
| `src/lib/` | Hilfs-Code ohne Oberfläche, z. B. die Verbindung zu Supabase. |
| `src/messages/` | Alle Texte der App (zurzeit nur Englisch). |
| `public/` | Dateien, die direkt erreichbar sind, z. B. später das App-Symbol. |
| `docs/` | Der Bauplan und andere Notizen. |
| `node_modules/` | Fremder Code, den die App benutzt (automatisch installiert, nicht anfassen, nicht auf GitHub). |
| `.env.local` | Deine geheimen Schlüssel. Nur auf deinem PC, nie auf GitHub. |
| `.env.example` | Vorlage für `.env.local`, ohne echte Werte. |
| `package.json` | Liste der benutzten Pakete und Befehle wie `npm run dev`. |
