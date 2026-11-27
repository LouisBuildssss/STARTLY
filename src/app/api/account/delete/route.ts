import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRouteUser } from "@/lib/supabase/server";

// Konto löschen. Durch "on delete cascade" in der Datenbank werden dabei
// automatisch auch alle Ziele, Aufgaben, Codes usw. gelöscht.
const Body = z.object({ confirm: z.string().max(40) });

export async function POST(request: Request) {
  const { supabase, user } = await getRouteUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });

  const { data: profile } = await supabase.from("profiles").select("username").eq("id", user.id).single();
  if (!profile || profile.username !== parsed.data.confirm.trim().toLowerCase()) {
    return Response.json({ error: "confirm" }, { status: 400 });
  }

  const { error } = await createAdminClient().auth.admin.deleteUser(user.id);
  if (error) {
    console.error("delete account failed", error);
    return Response.json({ error: "error" }, { status: 500 });
  }
  await supabase.auth.signOut();
  return Response.json({ ok: true });
}
