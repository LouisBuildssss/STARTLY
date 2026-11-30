"use client";
// Ziele: diese Woche (1–5), dieser Monat (1), dieses Jahr (optional, 1).

import { useCallback, useState } from "react";
import { useSession } from "@/components/AppShell";
import { GoalSection } from "@/components/GoalSection";
import { ButtonLink, Display, ErrorText, Spinner } from "@/components/ui";
import { fetchCurrentGoals, type CurrentGoals } from "@/lib/data";
import { periodStart } from "@/lib/time";
import { usePageData } from "@/lib/useOnForeground";
import { t } from "@/messages/en";

export default function GoalsPage() {
  const { profile } = useSession();
  const tz = profile.timezone;
  const [goals, setGoals] = useState<CurrentGoals | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setGoals(await fetchCurrentGoals(tz));
      setError(null);
    } catch {
      setError(t.common.offline);
    }
  }, [tz]);

  usePageData(load);

  return (
    <div className="space-y-4">
      <Display className="mb-6 text-[52px]">{t.goals.title}</Display>
      <ErrorText>{error}</ErrorText>
      {!goals ? (
        <Spinner />
      ) : (
        <>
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
          <div className="grid grid-cols-2 gap-2 pt-2">
            <ButtonLink href="/week" variant="secondary">
              {t.goals.planWeek}
            </ButtonLink>
            <ButtonLink href="/ideas" variant="secondary">
              {t.goals.ideas}
            </ButtonLink>
          </div>
        </>
      )}
    </div>
  );
}
