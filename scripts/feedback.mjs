// Umfrage-Antworten lesen (anonym gespeichert im privaten Supabase-Speicher "feedback").
//
//   node scripts/feedback.mjs            → alle Antworten anzeigen (neueste zuerst)
//   node scripts/feedback.mjs setup      → Speicher einmalig anlegen
//   node scripts/feedback.mjs cleanup    → Antworten löschen, die älter als 12 Monate sind
//                                          (so steht es in der Datenschutzerklärung)
//
// Liest die Supabase-Adresse und den geheimen Schlüssel aus .env.local (gibt sie nie aus).
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const project = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  readFileSync(path.join(project, ".env.local"), "utf8")
    .split(/\r?\n/)
    .filter((line) => /^[A-Z_]+=/.test(line))
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i), line.slice(i + 1).replace(/^"|"$/g, "")];
    }),
);
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const BUCKET = "feedback";
const mode = process.argv[2] ?? "list";

/** Alle Dateien: Ordner = Tag (JJJJ-MM-TT), darin eine Datei pro Antwort. */
async function allFiles() {
  const { data: days, error } = await admin.storage.from(BUCKET).list("", { limit: 1000 });
  if (error) throw error;
  const files = [];
  for (const day of days) {
    const { data: inDay, error: dayError } = await admin.storage.from(BUCKET).list(day.name, { limit: 1000 });
    if (dayError) throw dayError;
    for (const f of inDay) files.push(`${day.name}/${f.name}`);
  }
  return files.sort().reverse();
}

if (mode === "setup") {
  const { error } = await admin.storage.createBucket(BUCKET, { public: false, fileSizeLimit: "10KB" });
  if (error && !/exist/i.test(error.message)) throw error;
  console.log(error ? "Speicher gab es schon." : "Speicher angelegt.");
} else if (mode === "cleanup") {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - 12);
  const old = (await allFiles()).filter((f) => f.slice(0, 10) < cutoff.toISOString().slice(0, 10));
  if (old.length > 0) {
    const { error } = await admin.storage.from(BUCKET).remove(old);
    if (error) throw error;
  }
  console.log(`${old.length} alte Antwort(en) gelöscht.`);
} else {
  const files = await allFiles();
  if (files.length === 0) console.log("Noch keine Antworten.");
  for (const file of files) {
    const { data, error } = await admin.storage.from(BUCKET).download(file);
    if (error) throw error;
    const entry = JSON.parse(await data.text());
    const stars = entry.rating ? "★".repeat(entry.rating) + "☆".repeat(5 - entry.rating) : "(keine Sterne)";
    console.log(`\n${entry.at.slice(0, 16).replace("T", " ")}  ${stars}`);
    if (entry.message) console.log(`  ${entry.message.replace(/\n/g, "\n  ")}`);
  }
  console.log(`\n${files.length} Antwort(en).`);
}
