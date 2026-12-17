import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AI_MODEL, SAFETY_RULES, getAiClient, consumeAiQuota } from "@/lib/ai";
import { getRouteUser } from "@/lib/supabase/server";
import { formatDayLong, nextQuarterHour, shiftDateKey, timeValue, todayKey } from "@/lib/time";

// "Plan my day" mit KI: Freitext → Liste von Aufgaben mit Uhrzeiten.
// Der Nutzer prüft die Vorschläge immer, bevor etwas gespeichert wird.

const Body = z.object({
  text: z.string().min(1).max(2000),
  // "tomorrow" steht auch für spätere Tage – für die KI zählt nur, ob schon Zeit vergangen ist.
  day: z.enum(["today", "tomorrow"]),
  weekGoals: z.array(z.object({ id: z.uuid(), title: z.string().max(200) })).max(5),
});

const PlanSchema = z.object({
  tasks: z
    .array(
      z.object({
        title: z.string().describe("Short, concrete task title in the user's language, max 80 characters"),
        time: z.string().describe("Start time in 24-hour format HH:MM"),
        goal_id: z.string().nullable().describe("id of the matching weekly goal from the list, or null"),
      }),
    )
    .describe("The tasks in chronological order, at most 12"),
});

const SYSTEM = `You turn what a young person wants to get done into a simple day plan.
Return one task per thing they mention, each with a start time.

Rules for times:
- Use exact times if given ("gym at 6" in the evening context means 18:00).
- Interpret vague times sensibly: "morning" 08:00, "before school" 07:00, "after school" 15:00, "afternoon" 15:00, "evening" 19:00, "tonight" 20:00, "before bed" 21:30.
- If no time is given, spread tasks over the free part of the day in a sensible order.
- If the plan is for today, never use a time earlier than the earliest allowed time you are given.
- Don't put two tasks at exactly the same time unless the user says so.

Rules for tasks:
- Keep titles short and concrete, in the same language the user wrote in. Don't invent extra tasks.
- Only set goal_id if a task clearly belongs to one of the given weekly goals; otherwise null.
- If the text contains no tasks, return an empty list.

${SAFETY_RULES}`;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function POST(request: Request) {
  const { supabase, user } = await getRouteUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });

  const client = getAiClient();
  if (!client) return Response.json({ error: "notSetUp" }, { status: 503 });

  if (!(await consumeAiQuota(user.id))) return Response.json({ error: "limit" }, { status: 429 });

  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
  const tz = profile?.timezone ?? "UTC";
  const { text, day, weekGoals } = parsed.data;
  const today = todayKey(tz);
  const planDay = day === "today" ? today : shiftDateKey(today, 1);
  const earliest = day === "today" ? nextQuarterHour(tz) : "06:00";

  const userContent = `<context>
Plan is for: ${day} (${formatDayLong(planDay)})
Current local time: ${timeValue(new Date(), tz)}
Earliest allowed start time: ${earliest}
Weekly goals: ${weekGoals.length ? weekGoals.map((g) => `\n- id=${g.id}: ${g.title}`).join("") : "none"}
</context>

<user_text>
${text}
</user_text>`;

  try {
    const response = await client.beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(PlanSchema) },
      system: SYSTEM,
      messages: [{ role: "user", content: userContent }],
    });

    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return Response.json({ error: "failed" }, { status: 502 });
    }

    // Antwort der KI prüfen, bevor sie an die App geht.
    const goalIds = new Set(weekGoals.map((g) => g.id));
    const tasks = response.parsed_output.tasks
      .slice(0, 12)
      .map((task) => {
        let time = TIME.test(task.time) ? task.time : earliest;
        if (day === "today" && time < earliest) time = earliest;
        return {
          title: task.title.trim().slice(0, 200),
          time,
          goal_id: task.goal_id && goalIds.has(task.goal_id) ? task.goal_id : null,
        };
      })
      .filter((task) => task.title.length > 0);

    return Response.json({ tasks });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) console.error("ai plan: rate limited");
    else if (err instanceof Anthropic.APIError) console.error("ai plan: API error", err.status, err.message);
    else console.error("ai plan failed", err);
    return Response.json({ error: "failed" }, { status: 502 });
  }
}
