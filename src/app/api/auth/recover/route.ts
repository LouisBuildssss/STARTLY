import { z } from "zod";
import { hashCode } from "@/lib/auth/recovery";
import { MIN_PASSWORD_LENGTH, normalizeUsername } from "@/lib/auth/username";
import { clientIp, createAdminClient, hitRateLimit } from "@/lib/supabase/admin";

// Passwort vergessen: Mit Benutzername + Wiederherstellungscode ein neues Passwort setzen.
const Body = z.object({
  username: z.string().max(40),
  code: z.string().max(40),
  newPassword: z.string().max(200),
});

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });

  const username = normalizeUsername(parsed.data.username);
  const { code, newPassword } = parsed.data;
  if (newPassword.length < MIN_PASSWORD_LENGTH) return Response.json({ error: "passwordShort" }, { status: 400 });

  // Gegen Durchprobieren: max. 10 Versuche pro Stunde pro Internet-Adresse
  // und max. 5 pro Stunde pro Benutzername.
  const ipOk = await hitRateLimit(`recover-ip:${clientIp(request)}`, 10, 3600);
  const userOk = await hitRateLimit(`recover-user:${username}`, 5, 3600);
  if (!ipOk || !userOk) return Response.json({ error: "tooMany" }, { status: 429 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
  if (!profile) return Response.json({ error: "recoverInvalid" }, { status: 400 });

  // Code als "benutzt" markieren – nur wenn er noch gültig ist (funktioniert genau einmal).
  const { data: usedRows, error: useError } = await admin
    .from("recovery_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("user_id", profile.id)
    .eq("code_hash", hashCode(code))
    .is("used_at", null)
    .select("id");
  if (useError) {
    console.error("recover: update failed", useError);
    return Response.json({ error: "error" }, { status: 500 });
  }
  if (!usedRows || usedRows.length === 0) return Response.json({ error: "recoverInvalid" }, { status: 400 });

  const { error: pwError } = await admin.auth.admin.updateUserById(profile.id, { password: newPassword });
  if (pwError) {
    console.error("recover: password update failed", pwError);
    return Response.json({ error: "error" }, { status: 500 });
  }

  const { count } = await admin
    .from("recovery_codes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", profile.id)
    .is("used_at", null);

  return Response.json({ ok: true, codesLeft: count ?? 0 });
}
