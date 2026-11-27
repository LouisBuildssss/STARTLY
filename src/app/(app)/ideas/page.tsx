"use client";
// Fragebogen für Zielvorschläge (überspringbar). Die KI schlägt vor,
// der Nutzer entscheidet: übernehmen, neu generieren oder selbst eintragen.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/AppShell";
import { Button, Card, ErrorText, Notice, PageHeader } from "@/components/ui";
import { addGoal, addTasks, fetchCurrentGoals } from "@/lib/data";
import { periodStart, shiftDateKey, todayKey } from "@/lib/time";
import { t } from "@/messages/en";

type Ideas = { month_goal: string; week_goals: string[]; daily_tasks: { title: string; time: string }[] };

export default function IdeasPage() {
  const router = useRouter();
  const { profile } = useSession();
  const tz = profile.timezone;
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [ideas, setIdeas] = useState<Ideas | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "saving">("idle");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const answered = Object.values(answers).filter((v) => v.trim()).length;

  async function generate() {
    if (answered < 3) return setError(t.questionnaire.answerSome);
    setState("loading");
    setError(null);
    setNotice(null);
    try {
      // Fragen als Klartext mitschicken, damit die KI weiß, worauf sich die Antwort bezieht.
      const labelled = Object.fromEntries(
        t.questionnaire.questions.filter((q) => answers[q.id]?.trim()).map((q) => [q.id, `${q.label} → ${answers[q.id]}`]),
      );
      const res = await fetch("/api/ai/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: labelled }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice(body.error === "notSetUp" ? t.questionnaire.notSetUp : body.error === "limit" ? t.questionnaire.limit : null);
        if (body.error !== "notSetUp" && body.error !== "limit") setError(t.questionnaire.failed);
        return;
      }
      setIdeas(body as Ideas);
    } catch {
      setError(t.common.offline);
    } finally {
      setState("idle");
    }
  }

  async function useIdeas() {
    if (!ideas) return;
    setState("saving");
    setError(null);
    try {
      const current = await fetchCurrentGoals(tz);
      const month = current.month ?? (await addGoal({ level: "month", title: ideas.month_goal, period_start: periodStart("month", tz) }));
      const free = Math.max(0, 5 - current.week.length);
      for (const title of ideas.week_goals.slice(0, free)) {
        await addGoal({ level: "week", title, period_start: periodStart("week", tz), parent_goal_id: month.id });
      }
      // Beispiel-Aufgaben für morgen eintragen (heute ist es oft schon zu spät).
      await addTasks(
        ideas.daily_tasks.map((task, i) => ({ key: String(i), title: task.title, time: task.time, goal_id: null })),
        shiftDateKey(todayKey(tz), 1),
        tz,
      );
      router.replace("/goals");
    } catch {
      setError(t.common.error);
      setState("idle");
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t.questionnaire.title} back="/goals" />

      {!ideas ? (
        <>
          <p className="text-zinc-600 dark:text-zinc-400">{t.questionnaire.intro}</p>
          {t.questionnaire.questions.map((q) => (
            <div key={q.id} className="space-y-2">
              <p className="font-semibold">{q.label}</p>
              {"options" in q ? (
                <div className="flex flex-wrap gap-2">
                  {q.options.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setAnswers((a) => ({ ...a, [q.id]: option }))}
                      className={`rounded-full border px-4 py-2 text-sm font-medium ${
                        answers[q.id] === option
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-900"
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              ) : (
                <input
                  value={answers[q.id] ?? ""}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  placeholder={q.placeholder}
                  maxLength={300}
                  className="h-12 w-full rounded-xl border border-zinc-300 bg-white px-3 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-900"
                />
              )}
            </div>
          ))}
          {notice && <Notice>{notice}</Notice>}
          <ErrorText>{error}</ErrorText>
          <Button size="lg" className="w-full" disabled={state === "loading"} onClick={generate}>
            {state === "loading" ? t.questionnaire.generating : t.questionnaire.generate}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => router.replace("/today")}>
            {t.common.skip}
          </Button>
        </>
      ) : (
        <>
          <Card>
            <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-zinc-500">{t.questionnaire.monthGoal}</h2>
            <p className="text-lg font-semibold">🎯 {ideas.month_goal}</p>
          </Card>
          <Card>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-zinc-500">{t.questionnaire.weekGoals}</h2>
            <ul className="space-y-1">
              {ideas.week_goals.map((g) => (
                <li key={g}>• {g}</li>
              ))}
            </ul>
          </Card>
          <Card>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-zinc-500">{t.questionnaire.dailyTasks}</h2>
            <ul className="space-y-1">
              {ideas.daily_tasks.map((task) => (
                <li key={task.title}>
                  <span className="mr-2 tabular-nums text-zinc-500">{task.time}</span>
                  {task.title}
                </li>
              ))}
            </ul>
          </Card>
          <ErrorText>{error}</ErrorText>
          <Button size="lg" className="w-full" disabled={state !== "idle"} onClick={useIdeas}>
            {state === "saving" ? t.questionnaire.using : t.questionnaire.use}
          </Button>
          <Button variant="secondary" className="w-full" disabled={state !== "idle"} onClick={generate}>
            {state === "loading" ? t.questionnaire.generating : t.questionnaire.again}
          </Button>
        </>
      )}
    </div>
  );
}
