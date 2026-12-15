"use client";
// Abend-Rückblick: Was wurde heute erledigt? Offenes auf morgen schieben
// oder verwerfen. Dazu die Serie (Streak) und die letzten 7 Tage.

import { useCallback, useState } from "react";
import { useSession } from "@/components/AppShell";
import { FocusStats } from "@/components/FocusStats";
import { MonthCalendar } from "@/components/MonthCalendar";
import { Button, ButtonLink, Card, Display, ErrorText, Icon, Spinner } from "@/components/ui";
import { computeStreak, dayCounts, fetchDayStats, fetchTasksForDay, moveTaskToNextDay, updateTask, type DayStat } from "@/lib/data";
import { fetchFocusSince } from "@/lib/docs";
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
    <div className="space-y-4">
      <Display className="mb-6 text-[52px]">{t.review.title}</Display>
      <ErrorText>{error}</ErrorText>

      {tasks === null ? (
        <Spinner />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Card>
              <p className="text-[13px] font-medium text-ink-faint">{t.review.streakTitle}</p>
              <p className="mt-2 flex items-baseline gap-2 font-display text-[44px] leading-none">
                {streak}
                <span className="font-sans text-[14px] text-ink-soft">{t.review.streakUnit(streak)}</span>
              </p>
            </Card>
            <Card>
              <p className="text-[13px] font-medium text-ink-faint">{t.review.done}</p>
              <p className="mt-2 font-display text-[44px] leading-none">
                {done.length}
                <span className="text-[24px] text-ink-faint">/{tasks.length}</span>
              </p>
            </Card>
          </div>
          <p className="px-1 text-[12px] leading-relaxed text-ink-faint">{t.review.streakHint}</p>

          <FocusStats entries={focus} days={stats.map((s) => s.key)} />

          <MonthCalendar tz={tz} refreshKey={stats} />

          {tasks.length === 0 ? (
            <Card>
              <p className="text-ink-soft">{t.review.nothing}</p>
            </Card>
          ) : (
            <>
              {open.length > 0 && (
                <Card>
                  <h2 className="mb-4 font-display text-[26px] leading-none">{t.review.notDone}</h2>
                  <ul className="divide-y divide-line-soft">
                    {open.map((task) => (
                      <li key={task.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                        <p className="font-display text-[18px] leading-6">
                          <span className="mr-3 tabular-nums text-ink-faint">{formatTime(task.scheduled_at, tz)}</span>
                          {task.title}
                        </p>
                        <div className="flex gap-2">
                          <Button size="sm" variant="secondary" className="flex-1" onClick={() => act(task, "move")}>
                            {t.review.moveTomorrow}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => act(task, "drop")}>
                            {t.review.drop}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
              {done.length > 0 && (
                <Card>
                  <h2 className="mb-4 font-display text-[26px] leading-none">{t.review.done}</h2>
                  <ul className="space-y-2">
                    {done.map((task) => (
                      <li key={task.id} className="flex items-center gap-3 font-display text-[18px] text-ink-soft">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-on-primary">
                          <Icon d="M5 12.5l4.5 4.5L19 7.5" className="h-3 w-3" />
                        </span>
                        {task.title}
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </>
          )}

          <Card>
            <h2 className="mb-5 font-display text-[26px] leading-none">{t.review.last7}</h2>
            <div className="flex h-36 items-end justify-between gap-2.5" role="img" aria-label={t.review.last7}>
              {stats.map((s) => (
                <div key={s.key} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="text-[11px] tabular-nums text-ink-faint">{s.planned > 0 ? `${s.done}/${s.planned}` : ""}</span>
                  <div className="relative flex h-24 w-full items-end overflow-hidden rounded-full bg-subtle">
                    <div className="absolute bottom-0 w-full rounded-full bg-line" style={{ height: `${(s.planned / max) * 100}%` }} />
                    <div
                      className={`absolute bottom-0 w-full rounded-full ${dayCounts(s) ? "bg-primary" : "bg-ink-faint"}`}
                      style={{ height: `${(s.done / max) * 100}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-ink-faint">{weekdayShort(s.key)}</span>
                </div>
              ))}
            </div>
          </Card>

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
