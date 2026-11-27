import "server-only";
import { createClient } from "@supabase/supabase-js";

// Supabase-Verbindung mit dem GEHEIMEN Schlüssel. Sie darf alles (auch RLS umgehen)
// und läuft deshalb nur auf dem Server – nie im Browser.
// "server-only" oben sorgt dafür, dass der Build abbricht, falls diese Datei
// aus Versehen im Browser-Code landet.
export function createAdminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY fehlt");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** IP-Adresse des Aufrufers (für die Begrenzung von Versuchen). */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

/** Zählt einen Versuch. false = zu viele Versuche. */
export async function hitRateLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("hit_rate_limit", {
    p_key: key,
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) throw error;
  return data === true;
}
