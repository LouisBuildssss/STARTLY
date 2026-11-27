"use client";
// Abend-Rückblick: Was wurde heute erledigt? Offenes auf morgen schieben
// oder verwerfen. Dazu die Serie (Streak) und die letzten 7 Tage.

import { useCallback, useState } from "react";
import { useSession } from "@/components/AppShell";
import { Button, ButtonLink, Card, ErrorText, Spinner } from "@/components/ui";
import { computeStreak, dayCounts, fetchDayStats, fetchTasksForDay, moveTaskToNextDay, updateTask, type DayStat } from "@/lib/data";
import { setBadge } from "@/lib/platform";
import { formatTime, lastDays, nowIn, todayKey, weekdayShort } from "@/lib/time";
import type { Task } from "@/lib/types";
import { usePageData } from "@/lib/useOnForeground";
import { t } from "@/messages/en";

export default function ReviewPage() {
  const { profile } = useSession();
  const tz = profile.timezone;
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [stats, setStats] = useState<DayStat[]>([]);
  const [streak, setStreak] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [today, history] = await Promise.all([
        fetchTasksForDay(todayKey(tz), tz),
        fetchDayStats(lastDays(60, tz), tz),
      ]);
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
      <h1 className="text-3xl font-bold tracking-tight">{t.review.title}</h1>
      <ErrorText>{error}</ErrorText>

      {tasks === null ? (
        <Spinner />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Card className="text-center">
              <p className="text-sm font-medium text-zinc-500">{t.review.streakTitle}</p>
              <p className="text-3xl font-bold">🔥 {t.review.streak(streak)}</p>
            </Card>
            <Card className="text-center">
              <p className="text-sm font-medium text-zinc-500">{t.review.done}</p>
              <p className="text-3xl font-bold">
                {done.length}
                <span className="text-lg text-zinc-400">/{tasks.length}</span>
              </p>
            </Card>
          </div>
          <p className="text-xs text-zinc-500">{t.review.streakHint}</p>

          {tasks.length === 0 ? (
            <Card>
              <p className="text-zinc-500">{t.review.nothing}</p>
            </Card>
          ) : (
            <>
              {open.length > 0 && (
                <Card>
                  <h2 className="mb-3 text-lg font-bold">{t.review.notDone}</h2>
                  <ul className="space-y-3">
                    {open.map((task) => (
                      <li key={task.id} className="space-y-2">
                        <p>
                          <span className="mr-2 text-sm tabular-nums text-zinc-500">{formatTime(task.scheduled_at, tz)}</span>
                          {task.title}
                        </p>
                        <div className="flex gap-2">
                          <Button size="sm" variant="secondary" className="flex-1" onClick={() => act(task, "move")}>
                            {t.review.moveTomorrow}
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => act(task, "drop")}>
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
                  <h2 className="mb-3 text-lg font-bold">{t.review.done}</h2>
                  <ul className="space-y-1">
                    {done.map((task) => (
                      <li key={task.id} className="text-emerald-700 dark:text-emerald-400">
                        ✓ {task.title}
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </>
          )}

          <Card>
            <h2 className="mb-3 text-lg font-bold">{t.review.last7}</h2>
            <div className="flex h-36 items-end justify-between gap-2" role="img" aria-label={t.review.last7}>
              {stats.map((s) => (
                <div key={s.key} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-xs tabular-nums text-zinc-500">{s.planned > 0 ? `${s.done}/${s.planned}` : ""}</span>
                  <div className="relative flex h-24 w-full items-end overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-800">
                    <div className="absolute bottom-0 w-full bg-indigo-200 dark:bg-indigo-900" style={{ height: `${(s.planned / max) * 100}%` }} />
                    <div
                      className={`absolute bottom-0 w-full ${dayCounts(s) ? "bg-emerald-500" : "bg-indigo-500"}`}
                      style={{ height: `${(s.done / max) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs text-zinc-500">{weekdayShort(s.key)}</span>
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
