import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createAdminClient, hitRateLimit } from "@/lib/supabase/admin";
import { getRouteUser } from "@/lib/supabase/server";

// Umfrage "Wie gefällt dir Laurive?": Sterne (1–5) und/oder ein Text.
// Wird ANONYM gespeichert – ohne Benutzername oder Konto-ID – als kleine Datei im
// privaten Supabase-Speicher "feedback". Lesen: node scripts/feedback.mjs
// (Speicher anlegen einmalig mit: node scripts/feedback.mjs setup)
const FEEDBACK_BUCKET = "feedback";

const Body = z
  .object({
    rating: z.number().int().min(1).max(5).nullable(),
    message: z.string().trim().max(1000),
  })
  .refine((b) => b.rating !== null || b.message.length > 0);

export async function POST(request: Request) {
  // Nur angemeldete Nutzer dürfen etwas schicken (gegen Spam) – gespeichert wird trotzdem anonym.
  const { user } = await getRouteUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });

  if (!(await hitRateLimit(`feedback:${user.id}`, 5, 24 * 60 * 60))) {
    return Response.json({ error: "tooMany" }, { status: 429 });
  }

  const now = new Date();
  const entry = { at: now.toISOString(), rating: parsed.data.rating, message: parsed.data.message };
  const path = `${now.toISOString().slice(0, 10)}/${now.getTime()}-${randomUUID().slice(0, 8)}.json`;
  const { error } = await createAdminClient()
    .storage.from(FEEDBACK_BUCKET)
    .upload(path, JSON.stringify(entry), { contentType: "application/json" });
  if (error) {
    console.error("feedback upload failed", error);
    return Response.json({ error: "error" }, { status: 500 });
  }
  return Response.json({ ok: true });
}
