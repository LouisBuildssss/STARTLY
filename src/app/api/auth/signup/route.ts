import { z } from "zod";
import { generateCodes } from "@/lib/auth/recovery";
import { MIN_PASSWORD_LENGTH, isValidUsername, normalizeUsername, usernameToEmail } from "@/lib/auth/username";
import { clientIp, createAdminClient, hitRateLimit } from "@/lib/supabase/admin";
import { isValidTimeZone } from "@/lib/time";

// Neues Konto anlegen: Benutzername + Passwort.
// Läuft auf dem Server, weil nur der Server Konten anlegen darf
// (in Supabase ist die normale Selbst-Registrierung ausgeschaltet).
const Body = z.object({
  username: z.string().max(40),
  password: z.string().max(200),
  timezone: z.string().max(60).optional(),
  // Häkchen "Ich bin mindestens 13 (unter 16: Eltern sind einverstanden)".
  ageConfirmed: z.boolean().optional(),
});

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });

  const username = normalizeUsername(parsed.data.username);
  const { password } = parsed.data;
  const timezone = parsed.data.timezone && isValidTimeZone(parsed.data.timezone) ? parsed.data.timezone : "UTC";

  if (!isValidUsername(username)) return Response.json({ error: "usernameInvalid" }, { status: 400 });
  if (password.length < MIN_PASSWORD_LENGTH) return Response.json({ error: "passwordShort" }, { status: 400 });
  if (parsed.data.ageConfirmed !== true) return Response.json({ error: "ageRequired" }, { status: 400 });

  // Höchstens 5 neue Konten pro Stunde von derselben Internet-Adresse.
  if (!(await hitRateLimit(`signup:${clientIp(request)}`, 5, 3600))) {
    return Response.json({ error: "tooMany" }, { status: 429 });
  }

  const admin = createAdminClient();

  const { data: existing } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
  if (existing) return Response.json({ error: "usernameTaken" }, { status: 409 });

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: usernameToEmail(username),
    password,
    email_confirm: true,
    // Wann das Alter bestätigt wurde – als Nachweis, falls jemand fragt.
    user_metadata: { username, age_confirmed_at: new Date().toISOString(), age_rule: "13+ (under 16 with parental consent)" },
  });
  if (createError || !created.user) {
    const msg = createError?.message ?? "";
    if (/already|exists|registered/i.test(msg)) return Response.json({ error: "usernameTaken" }, { status: 409 });
    if (/password/i.test(msg)) return Response.json({ error: "passwordShort" }, { status: 400 });
    console.error("signup: createUser failed", createError);
    return Response.json({ error: "error" }, { status: 500 });
  }

  const userId = created.user.id;
  // Neue Konten starten "hart": Erinnerung zur Uhrzeit, nach 10 Minuten Alarm,
  // danach alle 10 Minuten wieder – bis zu 10-mal (in Settings änderbar).
  const { error: profileError } = await admin
    .from("profiles")
    .insert({ id: userId, username, timezone, nag_interval_minutes: 10, nag_max: 10 });
  if (profileError) {
    await admin.auth.admin.deleteUser(userId);
    if (profileError.code === "23505") return Response.json({ error: "usernameTaken" }, { status: 409 });
    console.error("signup: profile insert failed", profileError);
    return Response.json({ error: "error" }, { status: 500 });
  }

  const { codes, hashes } = generateCodes();
  const { error: codesError } = await admin
    .from("recovery_codes")
    .insert(hashes.map((code_hash) => ({ user_id: userId, code_hash })));
  if (codesError) {
    await admin.auth.admin.deleteUser(userId);
    console.error("signup: codes insert failed", codesError);
    return Response.json({ error: "error" }, { status: 500 });
  }

  // Die Codes im Klartext gibt es nur dieses eine Mal.
  return Response.json({ codes });
}
