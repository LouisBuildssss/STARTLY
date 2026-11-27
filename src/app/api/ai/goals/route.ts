import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { AI_MODEL, SAFETY_RULES, consumeAiQuota, getAiClient } from "@/lib/ai";
import { getRouteUser } from "@/lib/supabase/server";

// Fragebogen → persönliche Zielvorschläge (1 Monatsziel, 3 Wochenziele, 3 Beispiel-Aufgaben).

const Body = z.object({
  answers: z.record(z.string().max(40), z.string().max(500)),
});

const IdeasSchema = z.object({
  month_goal: z.string().describe("One concrete, achievable goal for this month"),
  week_goals: z.array(z.string()).describe("Exactly 3 small, concrete goals for this week that lead to the month goal"),
  daily_tasks: z
    .array(z.object({ title: z.string(), time: z.string().describe("HH:MM, 24-hour") }))
    .describe("Exactly 3 example tasks for a normal day, each small enough to finish in under an hour"),
});

const SYSTEM = `You help a young person who procrastinates a lot to set goals.
From their answers, suggest one month goal, three week goals and three example daily tasks.

Make every suggestion concrete and small: something they can clearly tick off.
Bad: "be more productive", "study more", "get fit".
Good: "study 20 minutes of math after school", "finish chapter 3 of the science project", "practice guitar for 15 minutes before dinner".
Fit the times to when they have energy and how much free time they have.
Write in the same language as their answers (English if unclear). Keep each item under 90 characters.

${SAFETY_RULES}`;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function POST(request: Request) {
  const { supabase, user } = await getRouteUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  const answers = Object.fromEntries(Object.entries(parsed.data.answers).filter(([, v]) => v.trim()));
  if (Object.keys(answers).length < 3) return Response.json({ error: "invalid" }, { status: 400 });

  // Antworten speichern (auch ohne KI nützlich, z. B. für den Export).
  await supabase.from("questionnaire_answers").insert({ answers });

  const client = getAiClient();
  if (!client) return Response.json({ error: "notSetUp" }, { status: 503 });
  if (!(await consumeAiQuota(user.id))) return Response.json({ error: "limit" }, { status: 429 });

  const userContent = `<answers>\n${Object.entries(answers)
    .map(([question, answer]) => `${question}: ${answer}`)
    .join("\n")}\n</answers>`;

  try {
    const response = await client.beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(IdeasSchema) },
      system: SYSTEM,
      messages: [{ role: "user", content: userContent }],
    });

    const out = response.parsed_output;
    if (response.stop_reason === "refusal" || !out) return Response.json({ error: "failed" }, { status: 502 });

    const clean = (s: string) => s.trim().slice(0, 200);
    return Response.json({
      month_goal: clean(out.month_goal),
      week_goals: out.week_goals.map(clean).filter(Boolean).slice(0, 3),
      daily_tasks: out.daily_tasks
        .slice(0, 3)
        .map((task) => ({ title: clean(task.title), time: TIME.test(task.time) ? task.time : "16:00" }))
        .filter((task) => task.title),
    });
  } catch (err) {
    if (err instanceof Anthropic.APIError) console.error("ai goals: API error", err.status, err.message);
    else console.error("ai goals failed", err);
    return Response.json({ error: "failed" }, { status: 502 });
  }
}
