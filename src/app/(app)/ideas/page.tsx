"use client";
// Fragebogen für Zielvorschläge (überspringbar). Die KI schlägt vor,
// der Nutzer entscheidet: übernehmen, neu generieren oder selbst eintragen.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/AppShell";
import { Button, Card, ErrorText, Notice, PageHeader, inputClass } from "@/components/ui";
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
    <div className="space-y-7">
      <PageHeader title={t.questionnaire.title} back="/goals" />

      {!ideas ? (
        <>
          <p className="text-[15px] leading-relaxed text-ink-soft">{t.questionnaire.intro}</p>
          {t.questionnaire.questions.map((q, i) => (
            <div key={q.id} className="space-y-3">
              <p className="text-[15px] font-medium leading-snug">
                <span className="mr-2 tabular-nums text-ink-faint">{String(i + 1).padStart(2, "0")}</span>
                {q.label}
              </p>
              {"options" in q ? (
                <div className="flex flex-wrap gap-2">
                  {q.options.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setAnswers((a) => ({ ...a, [q.id]: option }))}
                      className={`h-10 rounded-full border px-4 text-[14px] transition-colors ${
                        answers[q.id] === option
                          ? "border-primary bg-primary text-on-primary"
                          : "border-line bg-card text-ink hover:border-ink-faint"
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
                  className={inputClass}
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
            <h2 className="mb-2 text-[13px] font-medium text-ink-faint">{t.questionnaire.monthGoal}</h2>
            <p className="font-display text-[28px] leading-tight">{ideas.month_goal}</p>
          </Card>
          <Card>
            <h2 className="mb-3 text-[13px] font-medium text-ink-faint">{t.questionnaire.weekGoals}</h2>
            <ul className="divide-y divide-line-soft">
              {ideas.week_goals.map((g) => (
                <li key={g} className="py-2.5 text-[15px] first:pt-0 last:pb-0">
                  {g}
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <h2 className="mb-3 text-[13px] font-medium text-ink-faint">{t.questionnaire.dailyTasks}</h2>
            <ul className="divide-y divide-line-soft">
              {ideas.daily_tasks.map((task) => (
                <li key={task.title} className="flex gap-4 py-2.5 text-[15px] first:pt-0 last:pb-0">
                  <span className="w-12 shrink-0 text-[13px] font-medium tabular-nums">{task.time}</span>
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
