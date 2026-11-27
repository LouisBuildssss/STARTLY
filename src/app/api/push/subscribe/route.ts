import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRouteUser } from "@/lib/supabase/server";

// Speichert die "Mitteilungs-Adresse" dieses Geräts für den angemeldeten Nutzer.
const Body = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
  deviceInfo: z.string().max(200).optional(),
});

export async function POST(request: Request) {
  const { user } = await getRouteUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  const { endpoint, keys, deviceInfo } = parsed.data;

  const admin = createAdminClient();
  // Falls dieses Gerät vorher einem anderen Konto gehörte: alten Eintrag entfernen.
  await admin.from("push_subscriptions").delete().eq("endpoint", endpoint);
  const { error } = await admin.from("push_subscriptions").insert({
    user_id: user.id,
    endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
    device_info: deviceInfo ?? null,
  });
  if (error) {
    console.error("subscribe failed", error);
    return Response.json({ error: "error" }, { status: 500 });
  }
  return Response.json({ ok: true });
}
