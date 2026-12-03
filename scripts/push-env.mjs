// Liest ausgewählte Werte aus .env.local und trägt sie bei Vercel (Production) ein,
// ohne sie anzuzeigen. Aufruf: node scripts/push-env.mjs NAME:typ NAME:typ ...
// typ: "secret" (im Vercel-Dashboard verdeckt) oder "config" (sichtbar).
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const project = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const specs = process.argv.slice(2);

const env = Object.fromEntries(
  readFileSync(path.join(project, ".env.local"), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")];
    }),
);

for (const spec of specs) {
  const [name, type = "secret"] = spec.split(":");
  const value = env[name];
  // Alten Eintrag entfernen (falls vorhanden).
  spawnSync("npx", ["vercel", "env", "rm", name, "production", "--yes"], { cwd: project, shell: true, encoding: "utf8" });
  if (!value) {
    console.log(`${name}: nicht in .env.local – bei Vercel entfernt bzw. übersprungen`);
    continue;
  }
  const res = spawnSync("npx", ["vercel", "env", "add", name, "production", "--type", type], {
    cwd: project,
    shell: true,
    input: Buffer.from(value, "utf8"),
    encoding: "utf8",
  });
  const out = `${res.stdout}\n${res.stderr}`;
  const ok = /Added|Success|✅/i.test(out);
  console.log(`${name} (${type}): ${ok ? "eingetragen" : "FEHLER"}`);
  // Bei Fehlern nur Zeilen zeigen, in denen der Wert nicht vorkommt.
  if (!ok) console.log(out.split("\n").filter((l) => !l.includes(value) && !/claude-code-hint/.test(l)).slice(-8).join("\n"));
}
