import { loadSubscriptions, sendToSubscriptions } from "@/lib/push/server";
import { createAdminClient, hitRateLimit } from "@/lib/supabase/admin";
import { getRouteUser } from "@/lib/supabase/server";
import { t } from "@/messages/en";

// "Send test notification" in den Einstellungen.
export async function POST() {
  const { user } = await getRouteUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!(await hitRateLimit(`push-test:${user.id}`, 10, 3600))) {
    return Response.json({ error: "tooMany" }, { status: 429 });
  }

  const admin = createAdminClient();
  const subs = (await loadSubscriptions(admin, [user.id])).get(user.id) ?? [];
  if (subs.length === 0) return Response.json({ error: "noDevices" }, { status: 400 });

  const sent = await sendToSubscriptions(admin, subs, {
    title: t.push.testTitle,
    body: t.push.testBody,
    url: "/settings",
    tag: "test",
  });
  if (sent === 0) return Response.json({ error: "failed" }, { status: 502 });
  return Response.json({ ok: true, sent });
}
