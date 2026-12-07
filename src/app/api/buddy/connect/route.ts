import { z } from "zod";
import { getBuddy, normalizeBuddyCode } from "@/lib/buddy";
import { loadSubscriptions, sendToSubscriptions } from "@/lib/push/server";
import { createAdminClient, hitRateLimit } from "@/lib/supabase/admin";
import { getRouteUser } from "@/lib/supabase/server";
import { t } from "@/messages/en";

// Mit dem Code eines Freundes verbinden. Danach passen beide gegenseitig aufeinander auf.
const Body = z.object({ code: z.string().max(20) });

export async function POST(request: Request) {
  const { user } = await getRouteUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  const code = parsed.success ? normalizeBuddyCode(parsed.data.code) : "";
  if (code.length !== 6) return Response.json({ error: "invalidCode" }, { status: 400 });

  // Gegen Durchprobieren von Codes: höchstens 10 Versuche pro Stunde.
  if (!(await hitRateLimit(`buddy-connect:${user.id}`, 10, 3600))) {
    return Response.json({ error: "tooMany" }, { status: 429 });
  }

  const admin = createAdminClient();
  const { data: owner } = await admin.from("buddy_codes").select("user_id").eq("code", code).maybeSingle();
  if (!owner) return Response.json({ error: "invalidCode" }, { status: 404 });
  const friendId = owner.user_id as string;
  if (friendId === user.id) return Response.json({ error: "ownCode" }, { status: 400 });

  const [mine, theirs] = await Promise.all([getBuddy(admin, user.id), getBuddy(admin, friendId)]);
  if (mine) return Response.json({ error: "alreadyHaveBuddy" }, { status: 409 });
  if (theirs) return Response.json({ error: "friendHasBuddy" }, { status: 409 });

  const { error } = await admin.from("buddies").insert([
    { user_id: user.id, buddy_id: friendId },
    { user_id: friendId, buddy_id: user.id },
  ]);
  if (error) {
    if (error.code === "23505") return Response.json({ error: "friendHasBuddy" }, { status: 409 });
    console.error("buddy connect failed", error);
    return Response.json({ error: "error" }, { status: 500 });
  }

  // Dem Freund Bescheid geben (wenn er Mitteilungen an hat).
  const [{ data: me }, { data: friend }] = await Promise.all([
    admin.from("profiles").select("username").eq("id", user.id).single(),
    admin.from("profiles").select("username").eq("id", friendId).single(),
  ]);
  try {
    const subs = (await loadSubscriptions(admin, [friendId])).get(friendId) ?? [];
    if (subs.length > 0 && me) {
      await sendToSubscriptions(admin, subs, {
        title: t.buddy.connectedPushTitle,
        body: t.buddy.connectedPushBody(me.username as string),
        url: "/settings",
        tag: "buddy",
      });
    }
  } catch (err) {
    console.error("buddy connect push failed", err);
  }

  return Response.json({ buddy: { username: (friend?.username as string) ?? "" } });
}
