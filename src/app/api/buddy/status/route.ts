import { getBuddy, getOrCreateCode } from "@/lib/buddy";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRouteUser } from "@/lib/supabase/server";

// Eigener Einladungs-Code und (falls vorhanden) der Benutzername des Aufpassers.
export async function POST() {
  const { user } = await getRouteUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  try {
    const [code, buddy] = await Promise.all([getOrCreateCode(admin, user.id), getBuddy(admin, user.id)]);
    return Response.json({ code, buddy: buddy ? { username: buddy.username } : null });
  } catch (err) {
    console.error("buddy status failed", err);
    return Response.json({ error: "error" }, { status: 500 });
  }
}
