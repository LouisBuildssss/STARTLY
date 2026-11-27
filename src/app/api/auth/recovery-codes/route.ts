import { generateCodes } from "@/lib/auth/recovery";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRouteUser } from "@/lib/supabase/server";

// Neue Wiederherstellungscodes erzeugen (die alten werden ungültig).
export async function POST() {
  const { user } = await getRouteUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const { codes, hashes } = generateCodes();

  const { error: delError } = await admin.from("recovery_codes").delete().eq("user_id", user.id);
  if (delError) return Response.json({ error: "error" }, { status: 500 });

  const { error } = await admin
    .from("recovery_codes")
    .insert(hashes.map((code_hash) => ({ user_id: user.id, code_hash })));
  if (error) return Response.json({ error: "error" }, { status: 500 });

  return Response.json({ codes });
}
