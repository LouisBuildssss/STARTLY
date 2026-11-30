// Baut aus der Datenbank-Migration und dem Wecker-Skript eine einzige SQL-Datei,
// die man in Supabase in den SQL Editor einfügt. Ergebnis: .env.setup.sql
// (beginnt mit ".env", landet also nie auf GitHub, weil das Wecker-Passwort drinsteht).
//
// Aufruf: node scripts/prepare-db-setup.mjs
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  readFileSync(path.join(root, ".env.local"), "utf8")
    .split(/\r?\n/)
    .filter((line) => /^[A-Z0-9_]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);

const secret = env.CRON_SECRET;
const appUrl = env.VAPID_SUBJECT; // die öffentliche Adresse der App
if (!secret || !appUrl) throw new Error("CRON_SECRET oder VAPID_SUBJECT fehlt in .env.local");

const migrationsDir = path.join(root, "supabase", "migrations");
const migrations = readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(path.join(migrationsDir, f), "utf8"));

const cron = readFileSync(path.join(root, "supabase", "cron.template.sql"), "utf8")
  .replaceAll("__CRON_SECRET__", secret)
  .replaceAll("__APP_URL__", appUrl.replace(/\/$/, ""));

writeFileSync(path.join(root, ".env.setup.sql"), [...migrations, cron].join("\n\n"), "utf8");
console.log("OK: .env.setup.sql erstellt");
