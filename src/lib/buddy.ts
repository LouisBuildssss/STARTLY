import "server-only";
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

// Aufpasser-Freunde ("Buddies"): zwei Konten passen gegenseitig aufeinander auf.
// Läuft nur auf dem Server – die Tabellen sind für die App selbst gesperrt.

// Ohne leicht verwechselbare Zeichen (0/O, 1/I/L).
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function randomCode(): string {
  const bytes = randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) code += ALPHABET[bytes[i] % ALPHABET.length];
  return code;
}

/** Macht Eingaben einheitlich: Kleinbuchstaben → groß, Leerzeichen/Bindestriche weg. */
export function normalizeBuddyCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Holt den eigenen Einladungs-Code – oder legt beim ersten Mal einen an. */
export async function getOrCreateCode(admin: SupabaseClient, userId: string): Promise<string> {
  const { data } = await admin.from("buddy_codes").select("code").eq("user_id", userId).maybeSingle();
  if (data?.code) return data.code as string;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode();
    const { error } = await admin.from("buddy_codes").insert({ user_id: userId, code });
    if (!error) return code;
    if (error.code !== "23505") throw error; // 23505 = Code gibt es schon → neuer Versuch
    const again = await admin.from("buddy_codes").select("code").eq("user_id", userId).maybeSingle();
    if (again.data?.code) return again.data.code as string; // gleichzeitig angelegt
  }
  throw new Error("could not create buddy code");
}

/** Wer ist mein Aufpasser? (ID + Benutzername) */
export async function getBuddy(admin: SupabaseClient, userId: string): Promise<{ id: string; username: string } | null> {
  const { data } = await admin.from("buddies").select("buddy_id").eq("user_id", userId).maybeSingle();
  if (!data?.buddy_id) return null;
  const { data: profile } = await admin.from("profiles").select("username").eq("id", data.buddy_id).maybeSingle();
  return profile ? { id: data.buddy_id as string, username: profile.username as string } : null;
}

/** Benutzernamen der Aufpasser für mehrere Nutzer auf einmal (für den Wecker). */
export async function buddyNamesFor(admin: SupabaseClient, userIds: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  if (userIds.length === 0) return names;
  const { data: pairs, error } = await admin.from("buddies").select("user_id, buddy_id").in("user_id", [...new Set(userIds)]);
  if (error || !pairs || pairs.length === 0) return names;
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, username")
    .in(
      "id",
      pairs.map((p) => p.buddy_id),
    );
  const byId = new Map((profiles ?? []).map((p) => [p.id as string, p.username as string]));
  for (const pair of pairs) {
    const name = byId.get(pair.buddy_id as string);
    if (name) names.set(pair.user_id as string, name);
  }
  return names;
}
