"use client";
// Abend-Rückblick: Was wurde heute erledigt? Offenes auf morgen schieben
// oder verwerfen. Dazu die Serie (Streak) und die letzten 7 Tage.

import { useCallback, useState } from "react";
import { useSession } from "@/components/AppShell";
import { BuddyAvatar } from "@/components/BuddyAvatar";
import { detectLevelUp, LevelUpOverlay, type LevelUpEvent } from "@/components/LevelUp";
import { MonthCalendar } from "@/components/MonthCalendar";
import { Button, ButtonLink, Card, Display, ErrorText, Icon, Spinner } from "@/components/ui";
import { LEVEL_STEPS, missingForNext, TRAITS, type BuddyStats } from "@/lib/buddyStats";
import { computeStreak, dayCounts, fetchBuddyStats, fetchDayStats, fetchTasksForDay, moveTaskToNextDay, updateTask, type DayStat } from "@/lib/data";
import { setBadge } from "@/lib/platform";
import { formatTime, lastDays, nowIn, todayKey, weekdayShort } from "@/lib/time";
import type { Task } from "@/lib/types";
import { usePageData } from "@/lib/useOnForeground";
import { t } from "@/messages/en";

export default function ReviewPage() {
  const { profile, userId } = useSession();
  const tz = profile.timezone;
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [stats, setStats] = useState<DayStat[]>([]);
  const [streak, setStreak] = useState(0);
  const [buddy, setBuddy] = useState<BuddyStats | null>(null);
  const [levelUp, setLevelUp] = useState<LevelUpEvent | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [today, history, buddyStats] = await Promise.all([
        fetchTasksForDay(todayKey(tz), tz),
        fetchDayStats(lastDays(60, tz), tz),
        fetchBuddyStats().catch(() => null),
      ]);
      setTasks(today);
      setStats(history.slice(-7));
      setStreak(computeStreak(history));
      setBuddy(buddyStats);
      if (buddyStats) {
        const up = detectLevelUp(userId, buddyStats);
        if (up) setLevelUp(up);
      }
      setBadge(today.filter((x) => x.status === "open").length);
      setError(null);
    } catch {
      setError(t.common.offline);
    }
  }, [tz, userId]);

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
          {buddy && <BuddyCard stats={buddy} />}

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
                        <p className="text-[15px]">
                          <span className="mr-3 text-[13px] tabular-nums text-ink-faint">{formatTime(task.scheduled_at, tz)}</span>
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
                      <li key={task.id} className="flex items-center gap-3 text-[15px] text-ink-soft">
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
      {levelUp && <LevelUpOverlay event={levelUp} onClose={() => setLevelUp(null)} />}
    </div>
  );
}

/** Der Buddy groß, darunter die drei Bereiche mit Stufe und Fortschritt. */
function BuddyCard({ stats }: { stats: BuddyStats }) {
  const b = t.buddy;
  const { levels } = stats;
  const [cheer, setCheer] = useState(0); // antippen → Buddy jubelt
  return (
    <Card>
      <div className="flex flex-col items-center text-center">
        <button type="button" onClick={() => setCheer((c) => c + 1)} className="rounded-3xl text-primary">
          <BuddyAvatar
            levels={levels}
            cheer={cheer}
            title={b.label(levels.strength, levels.faith, levels.mind)}
            className="h-56 w-[204px]"
          />
        </button>
        <h2 className="mt-3 font-display text-[30px] leading-none">{b.title}</h2>
        <p className="mt-1.5 text-[14px] text-ink-soft">{b.intro}</p>
      </div>

      <ul className="mt-6 space-y-5">
        {TRAITS.map((trait) => {
          const count = stats.counts[trait];
          const level = levels[trait];
          const missing = missingForNext(count);
          const from = LEVEL_STEPS[level];
          const to = missing === null ? from : LEVEL_STEPS[level + 1];
          const progress = missing === null ? 1 : (count - from) / (to - from);
          return (
            <li key={trait}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[15px] font-medium">
                  {b.traits[trait].name}
                  <span className="ml-2 text-[13px] font-normal text-ink-faint">{b.level(level)}</span>
                </p>
                <p className="text-[13px] tabular-nums text-ink-soft">{b.count(count)}</p>
              </div>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-subtle"
                role="progressbar"
                aria-label={b.traits[trait].name}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
              >
                <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(progress * 100, 2)}%` }} />
              </div>
              <p className="mt-1.5 text-[12px] text-ink-faint">
                {missing === null ? b.max : b.next(missing)} · {b.traits[trait].hint}
              </p>
            </li>
          );
        })}
      </ul>

      <p className="mt-6 border-t border-line-soft pt-4 text-[12px] leading-relaxed text-ink-faint">
        {b.total(stats.total)} · {b.howItWorks}
      </p>
    </Card>
  );
}
