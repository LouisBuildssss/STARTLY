"use client";
// Gewohnheiten (jeden Tag) und Ziele: diese Woche (1–5), dieser Monat (1), dieses Jahr (optional, 1).

import { useCallback, useState } from "react";
import { useSession } from "@/components/AppShell";
import { GoalSection } from "@/components/GoalSection";
import { HabitSection, type HabitView } from "@/components/HabitSection";
import { ButtonLink, Display, ErrorText, Icon, Spinner, icons } from "@/components/ui";
import { fetchCurrentGoals, fetchTasksBetween, type CurrentGoals } from "@/lib/data";
import { countTowardGoals, type GoalMap } from "@/lib/goalChain";
import { habitStreak } from "@/lib/habit";
import { fetchHabitDays, fetchToday } from "@/lib/habits";
import { setBadge } from "@/lib/platform";
import { periodStart, shiftDateKey } from "@/lib/time";
import { usePageData } from "@/lib/useOnForeground";
import { t } from "@/messages/en";

export function GoalsScreen({ aiEnabled }: { aiEnabled: boolean }) {
  const { profile } = useSession();
  const tz = profile.timezone;
  const [goals, setGoals] = useState<CurrentGoals | null>(null);
  const [habits, setHabits] = useState<HabitView[]>([]);
  // Wie viele Aufgaben dieser Woche zahlen auf jedes Ziel ein (Ziel-Kette)?
  const [counts, setCounts] = useState<ReturnType<typeof countTowardGoals>>(() => new Map());
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const week = periodStart("week", tz);
      const [current, today, weekTasks] = await Promise.all([
        fetchCurrentGoals(tz),
        fetchToday(tz),
        fetchTasksBetween(week, shiftDateKey(week, 7), tz),
      ]);
      const known: GoalMap = new Map([...current.week, current.month, current.year].filter((g) => !!g).map((g) => [g.id, g]));
      setCounts(countTowardGoals(weekTasks, known));
      const days = await Promise.all(today.habits.map((h) => fetchHabitDays(h, today.day)));
      setHabits(
        today.habits.map((habit, i) => ({
          habit,
          status: days[i].get(today.day) ?? null,
          streak: habitStreak(days[i], today.day, habit.from),
        })),
      );
      setBadge(today.tasks.filter((x) => x.status === "open").length);
      setGoals(current);
      setError(null);
    } catch {
      setError(t.common.offline);
    }
  }, [tz]);

  usePageData(load);

  return (
    <div className="page space-y-10">
      <header className="space-y-3">
        <Display>{t.goals.title}</Display>
        <p className="text-[15px] leading-relaxed text-ink-soft">{t.goals.intro}</p>
      </header>
      <ErrorText>{error}</ErrorText>
      {!goals ? (
        <Spinner />
      ) : (
        <>
          <HabitSection habits={habits} tz={tz} onChanged={load} />
          <GoalSection
            level="week"
            title={t.goals.week}
            hint={t.goals.weekHint}
            goals={goals.week}
            periodStart={periodStart("week", tz)}
            parentOptions={goals.month ? [goals.month] : []}
            counts={counts}
            onChanged={load}
          />
          <GoalSection
            level="month"
            title={t.goals.month}
            hint={t.goals.monthHint}
            goals={goals.month ? [goals.month] : []}
            periodStart={periodStart("month", tz)}
            parentOptions={goals.year ? [goals.year] : []}
            counts={counts}
            onChanged={load}
          />
          <GoalSection
            level="year"
            title={t.goals.year}
            badge={t.goals.yearOptional}
            hint={t.goals.yearHint}
            goals={goals.year ? [goals.year] : []}
            periodStart={periodStart("year", tz)}
            parentOptions={[]}
            counts={counts}
            onChanged={load}
          />
          {aiEnabled && (
            <ButtonLink href="/ideas" variant="secondary" className="w-full">
              <Icon d={icons.sparkle} className="h-[18px] w-[18px]" />
              {t.goals.ideas}
            </ButtonLink>
          )}
        </>
      )}
    </div>
  );
}
