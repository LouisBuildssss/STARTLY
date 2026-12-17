"use client";
// Abend-Rückblick: Was wurde heute erledigt? Offenes auf morgen schieben
// oder verwerfen. Dazu die Serie (Streak) und die letzten 7 Tage.

import { useCallback, useState } from "react";
import { useSession } from "@/components/AppShell";
import { FocusStats } from "@/components/FocusStats";
import { MonthCalendar } from "@/components/MonthCalendar";
import { CountUp } from "@/components/motion";
import { Bars, Button, ButtonLink, Display, ErrorText, Section, Spinner, Strike } from "@/components/ui";
import { computeStreak, dayCounts, fetchDayStats, fetchTasksForDay, moveTaskToNextDay, updateTask, type DayStat } from "@/lib/data";
import { fetchFocusSince } from "@/lib/docs";
import { isHabitTask } from "@/lib/habit";
import { setBadge } from "@/lib/platform";
import { formatTime, lastDays, nowIn, todayKey, weekdayShort } from "@/lib/time";
import type { FocusEntry, Task } from "@/lib/types";
import { usePageData } from "@/lib/useOnForeground";
import { t } from "@/messages/en";

export default function ReviewPage() {
  const { profile } = useSession();
  const tz = profile.timezone;
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [stats, setStats] = useState<DayStat[]>([]);
  const [streak, setStreak] = useState(0);
  const [focus, setFocus] = useState<FocusEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [today, history, focusEntries] = await Promise.all([
        fetchTasksForDay(todayKey(tz), tz),
        fetchDayStats(lastDays(60, tz), tz),
        fetchFocusSince(lastDays(7, tz)[0]),
      ]);
      setFocus(focusEntries);
      setTasks(today);
      setStats(history.slice(-7));
      setStreak(computeStreak(history));
      setBadge(today.filter((x) => x.status === "open").length);
      setError(null);
    } catch {
      setError(t.common.offline);
    }
  }, [tz]);

  usePageData(load);

  async function act(task: Task, action: "move" | "drop") {
    try {
      if (action === "move") await moveTaskToNextDay(task);
      else await updateTask(task.id, { status: "dropped" });
      await load();
    } catch {
      setError(t.common.error);
    }
  }

  const done = tasks?.filter((x) => x.status === "done") ?? [];
  const open = tasks?.filter((x) => x.status === "open") ?? [];
  const max = Math.max(1, ...stats.map((s) => s.planned));
  const isSunday = nowIn(tz).getDay() === 0;

  return (
    <div className="page space-y-10">
      <Display>{t.review.title}</Display>
      <ErrorText>{error}</ErrorText>

      {tasks === null ? (
        <Spinner />
      ) : (
        <>
          <Section>
            <dl className="grid grid-cols-2">
              <div>
                <dt className="text-[15px] text-ink-soft">{t.review.streakTitle}</dt>
                <dd
                  className={`mt-1 flex items-baseline gap-2 font-display text-[60px] leading-[0.95] tabular-nums ${streak > 0 ? "text-leaf" : ""}`}
                >
                  <CountUp value={streak} />
                  <span className="text-[21px]">{t.review.streakUnit(streak)}</span>
                </dd>
              </div>
              <div>
                <dt className="text-[15px] text-ink-soft">{t.review.done}</dt>
                <dd className="mt-1 font-display text-[60px] leading-[0.95] tabular-nums">
                  <CountUp value={done.length} />
                  <span className="text-[30px] text-ink-faint">/{tasks.length}</span>
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-[15px] leading-relaxed text-ink-faint">{t.review.streakHint}</p>
          </Section>

          <FocusStats entries={focus} days={stats.map((s) => s.key)} />

          <MonthCalendar tz={tz} refreshKey={stats} />

          {tasks.length === 0 ? (
            <Section>
              <p className="text-ink-soft">{t.review.nothing}</p>
            </Section>
          ) : (
            <>
              {open.length > 0 && (
                <Section title={t.review.notDone}>
                  <ul className="space-y-3">
                    {open.map((task) => (
                      <li key={task.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                        <p className="flex gap-4 font-display text-[21px] leading-[26px]">
                          <span className="tabular-nums text-ink-faint">{formatTime(task.scheduled_at, tz)}</span>
                          <span className="min-w-0 [overflow-wrap:anywhere]">{task.title}</span>
                        </p>
                        <div className="flex gap-2">
                          {/* Gewohnheiten kommen morgen von selbst wieder, die verschiebt man nicht. */}
                          {!isHabitTask(task.id) && (
                            <Button size="sm" variant="secondary" className="flex-1" onClick={() => act(task, "move")}>
                              {t.review.moveTomorrow}
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant={isHabitTask(task.id) ? "secondary" : "ghost"}
                            className={isHabitTask(task.id) ? "flex-1" : ""}
                            onClick={() => act(task, "drop")}
                          >
                            {isHabitTask(task.id) ? t.habits.skip : t.review.drop}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
              {done.length > 0 && (
                <Section title={t.review.done}>
                  <ul className="space-y-2">
                    {done.map((task) => (
                      <li key={task.id} className="font-display text-[21px] leading-[26px] [overflow-wrap:anywhere]">
                        <Strike on>{task.title}</Strike>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </>
          )}

          <Section title={t.review.last7}>
            {/* Rahmen = geplant, schwarz = geschafft, schraffiert = weniger als die Hälfte */}
            <Bars
              leaf
              label={t.review.last7}
              bars={stats.map((s, i) => ({
                key: s.key,
                top: s.planned > 0 ? `${s.done}/${s.planned}` : "",
                bottom: weekdayShort(s.key),
                today: i === stats.length - 1,
                outline: s.planned / max,
                fill: s.done / max,
                hatched: !dayCounts(s),
              }))}
            />
          </Section>

          {isSunday && (
            <ButtonLink href="/week" size="lg" className="w-full">
              {t.review.planWeek}
            </ButtonLink>
          )}
        </>
      )}
    </div>
  );
}
