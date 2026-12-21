"use client";
// Wochenplanung (sonntags): Rückblick auf letzte Woche, offene Gedanken der Woche,
// neue Wochenziele, Monatsziel prüfen.

import { useCallback, useState } from "react";
import { usePageData } from "@/lib/useOnForeground";
import { useSession } from "@/components/AppShell";
import { GoalSection } from "@/components/GoalSection";
import { ThoughtReview } from "@/components/ThoughtReview";
import { Button, ButtonLink, ErrorText, PageHeader, Section, Strike, Spinner } from "@/components/ui";
import { addGoal, fetchCurrentGoals, fetchGoalsForPeriod, fetchTasksBetween, type CurrentGoals } from "@/lib/data";
import { periodStart } from "@/lib/time";
import type { Goal } from "@/lib/types";
import { t } from "@/messages/en";

type LastWeek = { done: number; total: number; goals: Goal[] };

export default function WeekPage() {
  const { profile } = useSession();
  const tz = profile.timezone;
  const [current, setCurrent] = useState<CurrentGoals | null>(null);
  const [last, setLast] = useState<LastWeek | null>(null);
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const thisWeek = periodStart("week", tz);
  const lastWeek = periodStart("week", tz, -1);

  const load = useCallback(async () => {
    try {
      const [cur, tasks, lastGoals] = await Promise.all([
        fetchCurrentGoals(tz),
        fetchTasksBetween(lastWeek, thisWeek, tz),
        fetchGoalsForPeriod("week", lastWeek),
      ]);
      setCurrent(cur);
      setLast({ done: tasks.filter((x) => x.status === "done").length, total: tasks.length, goals: lastGoals });
      setError(null);
    } catch {
      setError(t.common.offline);
    }
  }, [tz, lastWeek, thisWeek]);

  usePageData(load);

  async function keep(goal: Goal) {
    try {
      await addGoal({
        level: "week",
        title: goal.title,
        period_start: thisWeek,
        parent_goal_id: current?.month?.id ?? null,
      });
      setKept((s) => new Set(s).add(goal.id));
      await load();
    } catch {
      setError(t.common.error);
    }
  }

  async function thoughtToGoal(title: string) {
    await addGoal({ level: "week", title, period_start: thisWeek, parent_goal_id: current?.month?.id ?? null });
    await load();
  }

  if (!current || !last) {
    return (
      <>
        <PageHeader title={t.week.title} back="/goals" />
        <ErrorText>{error}</ErrorText>
        {!error && <Spinner />}
      </>
    );
  }

  const thisWeekTitles = new Set(current.week.map((g) => g.title));

  return (
    <div className="page space-y-10">
      <PageHeader title={t.week.title} back="/goals" />
      <ErrorText>{error}</ErrorText>

      <Section title={t.week.lastWeek}>
        <p className="text-[15px] text-ink-soft">
          {last.total > 0 ? t.week.tasksDone(last.done, last.total) : t.week.noTasks}
        </p>
        {last.goals.length > 0 && (
          <div className="mt-5 space-y-3">
            <h3 className="text-[15px] font-medium text-ink-faint">{t.week.lastGoals}</h3>
            <ul>
              {last.goals.map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span className="font-display text-[21px] leading-[26px]">
                    <Strike on={g.status === "done"}>{g.title}</Strike>
                  </span>
                  {g.status === "active" &&
                    (kept.has(g.id) || thisWeekTitles.has(g.title) ? (
                      <span className="text-[15px] text-ink-faint">{t.week.kept}</span>
                    ) : (
                      current.week.length < 5 && (
                        <Button size="sm" variant="secondary" onClick={() => keep(g)}>
                          {t.week.keep}
                        </Button>
                      )
                    ))}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      <ThoughtReview canAddGoal={current.week.length < 5} onMakeGoal={thoughtToGoal} />

      <GoalSection
        level="week"
        title={t.week.thisWeek}
        hint={t.goals.weekHint}
        goals={current.week}
        periodStart={thisWeek}
        parentOptions={current.month ? [current.month] : []}
        onChanged={load}
      />

      {current.month ? (
        <Section title={t.week.monthCheck}>
          <p className="font-display text-[26px] leading-tight">{current.month.title}</p>
        </Section>
      ) : (
        <GoalSection
          level="month"
          title={t.week.monthCheck}
          hint={t.week.monthMissing}
          goals={[]}
          periodStart={periodStart("month", tz)}
          parentOptions={current.year ? [current.year] : []}
          onChanged={load}
        />
      )}

      <ButtonLink href="/today" size="lg" className="w-full">
        {t.week.finish}
      </ButtonLink>
    </div>
  );
}
