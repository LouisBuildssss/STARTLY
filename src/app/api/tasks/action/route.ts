import { z } from "zod";
import { getRouteUser } from "@/lib/supabase/server";

// Wird von den Knöpfen in der Mitteilung aufgerufen (vor allem Android):
// "Done" hakt ab, "In 15 min" erinnert in 15 Minuten noch einmal.
const Body = z.object({
  taskId: z.uuid(),
  action: z.enum(["done", "snooze"]),
});

export async function POST(request: Request) {
  const { supabase, user } = await getRouteUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  const { taskId, action } = parsed.data;

  if (action === "done") {
    const { error } = await supabase.from("tasks").update({ status: "done" }).eq("id", taskId);
    if (error) return Response.json({ error: "error" }, { status: 500 });
    return Response.json({ ok: true });
  }

  const [{ data: task }, { data: profile }] = await Promise.all([
    supabase.from("tasks").select("reminders_sent").eq("id", taskId).single(),
    supabase.from("profiles").select("nag_max").eq("id", user.id).single(),
  ]);
  if (!task || !profile) return Response.json({ error: "notFound" }, { status: 404 });

  const { error } = await supabase
    .from("tasks")
    .update({
      snoozed_until: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      last_reminded_at: null,
      // Damit nach dem Schlummern garantiert noch eine Erinnerung kommt.
      reminders_sent: Math.min(task.reminders_sent, profile.nag_max - 1),
    })
    .eq("id", taskId);
  if (error) return Response.json({ error: "error" }, { status: 500 });
  return Response.json({ ok: true });
}
