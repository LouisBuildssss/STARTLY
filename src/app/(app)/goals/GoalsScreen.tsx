"use client";
// Gewohnheiten (jeden Tag) und Ziele: diese Woche (1–5), dieser Monat (1), dieses Jahr (optional, 1).

import { useCallback, useState } from "react";
import { useSession } from "@/components/AppShell";
import { GoalSection } from "@/components/GoalSection";
import { HabitSection, type HabitView } from "@/components/HabitSection";
import { ButtonLink, Display, ErrorText, Icon, Spinner, icons } from "@/components/ui";
import { fetchCurrentGoals, type CurrentGoals } from "@/lib/data";
import { habitStreak } from "@/lib/habit";
import { fetchHabitDays, fetchToday } from "@/lib/habits";
import { setBadge } from "@/lib/platform";
import { periodStart } from "@/lib/time";
import { usePageData } from "@/lib/useOnForeground";
import { t } from "@/messages/en";

export function GoalsScreen({ aiEnabled }: { aiEnabled: boolean }) {
  const { profile } = useSession();
  const tz = profile.timezone;
  const [goals, setGoals] = useState<CurrentGoals | null>(null);
  const [habits, setHabits] = useState<HabitView[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [current, today] = await Promise.all([fetchCurrentGoals(tz), fetchToday(tz)]);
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
            onChanged={load}
          />
          <GoalSection
            level="month"
            title={t.goals.month}
            hint={t.goals.monthHint}
            goals={goals.month ? [goals.month] : []}
            periodStart={periodStart("month", tz)}
            parentOptions={goals.year ? [goals.year] : []}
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
