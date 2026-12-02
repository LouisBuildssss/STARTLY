import "server-only";
import { createHash, randomBytes } from "node:crypto";

// Wiederherstellungscodes: 8 zufällige Codes wie "K7QF-2MXP-9TRA".
// Gespeichert wird nur ein "Hash" (ein Fingerabdruck). Aus dem Hash kann
// niemand den Code zurückrechnen – man kann nur prüfen, ob ein Code passt.

export const CODE_COUNT = 8;
// Ohne leicht verwechselbare Zeichen (0/O, 1/I/L).
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function randomCode(): string {
  const bytes = randomBytes(12);
  let chars = "";
  for (let i = 0; i < 12; i++) chars += ALPHABET[bytes[i] % ALPHABET.length];
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/** Macht Eingaben einheitlich: Kleinbuchstaben → groß, Leerzeichen/Bindestriche weg. */
export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// "startly-recovery:" stammt vom alten Arbeitstitel. NICHT ändern: Sonst passen
// die gespeicherten Codes aller bestehenden Konten nicht mehr.
export function hashCode(code: string): string {
  return createHash("sha256").update(`startly-recovery:${normalizeCode(code)}`).digest("hex");
}

export function generateCodes(): { codes: string[]; hashes: string[] } {
  const codes = Array.from({ length: CODE_COUNT }, randomCode);
  return { codes, hashes: codes.map(hashCode) };
}
