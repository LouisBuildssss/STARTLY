import { createAdminClient } from "@/lib/supabase/admin";
import { getRouteUser } from "@/lib/supabase/server";

// Verbindung zum Aufpasser trennen – in beide Richtungen.
export async function POST() {
  const { user } = await getRouteUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const { error } = await admin.from("buddies").delete().or(`user_id.eq.${user.id},buddy_id.eq.${user.id}`);
  if (error) {
    console.error("buddy remove failed", error);
    return Response.json({ error: "error" }, { status: 500 });
  }
  return Response.json({ ok: true });
}
