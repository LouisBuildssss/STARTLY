"use client";
// Kalender-Übersicht: ein ganzer Monat auf einen Blick. Jeder Tag zeigt, wie er lief:
// ausgefüllt = alles erledigt, Ring = mindestens die Hälfte, grau = weniger.
// Kommende Tage mit Aufgaben haben einen Punkt, heute einen goldenen Ring.
// Tag antippen → Aufgaben dieses Tages.

import { useEffect, useState } from "react";
import { Button, Card, Icon, Sheet, Spinner } from "@/components/ui";
import { dayCounts, fetchDayStats, fetchTasksForDay, type DayStat } from "@/lib/data";
import { formatDayLong, formatTime, shiftDateKey, todayKey, weekdayShort } from "@/lib/time";
import type { Task } from "@/lib/types";
import { t } from "@/messages/en";

const pad = (n: number) => String(n).padStart(2, "0");

/** Alle Tage eines Monats ("2026-12-01" … "2026-12-31"). */
function monthKeys(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  return Array.from({ length: days }, (_, i) => `${y}-${pad(m)}-${pad(i + 1)}`);
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}

function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(new Date(y, m - 1, 1));
}

// Woche beginnt am Montag (2024-01-01 war ein Montag).
const WEEKDAYS = Array.from({ length: 7 }, (_, i) => weekdayShort(shiftDateKey("2024-01-01", i)));

export function MonthCalendar({ tz, refreshKey }: { tz: string; refreshKey?: unknown }) {
  const today = todayKey(tz);
  const [month, setMonth] = useState(() => `${today.slice(0, 8)}01`);
  const [stats, setStats] = useState<Map<string, DayStat> | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [dayTasks, setDayTasks] = useState<Task[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchDayStats(monthKeys(month), tz)
      .then((list) => {
        if (cancelled) return;
        setStats(new Map(list.map((s) => [s.key, s])));
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [month, tz, refreshKey]);

  function go(delta: number) {
    setStats(null);
    setMonth((m) => shiftMonth(m, delta));
  }

  function openDay(key: string) {
    setSelected(key);
    setDayTasks(null);
    fetchTasksForDay(key, tz, true)
      .then(setDayTasks)
      .catch(() => setDayTasks([]));
  }

  const keys = monthKeys(month);
  const [y, m] = month.split("-").map(Number);
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7; // leere Felder vor dem 1.

  // Bilanz: vergangene Tage (inkl. heute) mit Aufgaben – wie viele davon "geschafft"?
  let planned = 0;
  let good = 0;
  for (const key of keys) {
    const s = stats?.get(key);
    if (!s || s.planned === 0 || key > today) continue;
    planned++;
    if (dayCounts(s)) good++;
  }

  return (
    <Card>
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="font-display text-[26px] leading-none">{monthLabel(month)}</h2>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" aria-label={t.calendar.prev} onClick={() => go(-1)}>
            <Icon d="M15 5l-7 7 7 7" className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" aria-label={t.calendar.next} onClick={() => go(1)}>
            <Icon d="M9 5l7 7-7 7" className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <p className="mb-4 text-[13px] text-ink-soft">{stats ? t.calendar.summary(good, planned) : " "}</p>

      {failed ? (
        <p className="py-6 text-center text-[14px] text-ink-soft">{t.common.offline}</p>
      ) : (
        <div className={`grid grid-cols-7 gap-y-1 text-center transition-opacity ${stats ? "" : "opacity-40"}`}>
          {WEEKDAYS.map((w) => (
            <span key={w} className="pb-1.5 text-[11px] font-medium text-ink-faint">
              {w}
            </span>
          ))}
          {Array.from({ length: offset }, (_, i) => (
            <span key={`blank-${i}`} />
          ))}
          {keys.map((key) => {
            const s = stats?.get(key);
            const p = s?.planned ?? 0;
            const d = s?.done ?? 0;
            const isPast = key < today;
            const isToday = key === today;
            let look = isPast ? "text-ink-faint" : "text-ink";
            if (p > 0 && d === p) look = "bg-primary text-on-primary";
            else if (s && p > 0 && dayCounts(s)) look = "border-2 border-primary text-ink";
            else if (p > 0 && isPast) look = "bg-subtle text-ink-soft";
            const upcoming = p > 0 && d < p && !isPast;
            return (
              <button
                key={key}
                type="button"
                onClick={() => openDay(key)}
                aria-label={`${formatDayLong(key)}${p ? `, ${t.calendar.dayDone(d, p)}` : ""}`}
                className="flex flex-col items-center rounded-xl py-0.5"
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-[14px] tabular-nums transition-colors ${look} ${
                    isToday ? "ring-2 ring-accent ring-offset-2 ring-offset-card" : ""
                  }`}
                >
                  {Number(key.slice(8))}
                </span>
                <span className={`mt-1 h-1 w-1 rounded-full ${upcoming ? "bg-ink-faint" : ""}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}

      {/* Legende */}
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-line-soft pt-4 text-[12px] text-ink-soft">
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-primary" aria-hidden="true" />
          {t.calendar.legendAll}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full border-2 border-primary" aria-hidden="true" />
          {t.calendar.legendHalf}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-subtle" aria-hidden="true" />
          {t.calendar.legendMissed}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-1 w-1 rounded-full bg-ink-faint" aria-hidden="true" />
          {t.calendar.legendPlanned}
        </li>
      </ul>

      <Sheet open={selected !== null} onClose={() => setSelected(null)} title={selected ? formatDayLong(selected) : ""}>
        {dayTasks === null ? (
          <Spinner />
        ) : dayTasks.length === 0 ? (
          <p className="pb-4 text-ink-soft">{t.calendar.nothing}</p>
        ) : (
          <ul className="divide-y divide-line-soft pb-4">
            {dayTasks.map((task) => (
              <li key={task.id} className="flex items-center gap-3 py-3">
                <TaskStatusIcon status={task.status} />
                <span className="w-14 shrink-0 text-[13px] tabular-nums text-ink-faint">{formatTime(task.scheduled_at, tz)}</span>
                <span
                  className={`min-w-0 flex-1 font-display text-[18px] leading-6 [overflow-wrap:anywhere] ${task.status === "open" ? "" : "text-ink-faint"} ${
                    task.status === "dropped" ? "line-through" : ""
                  }`}
                >
                  {task.title}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </Card>
  );
}

function TaskStatusIcon({ status }: { status: Task["status"] }) {
  if (status === "done") {
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
        <Icon d="M5 12.5l4.5 4.5L19 7.5" className="h-3 w-3" />
        <span className="sr-only">{t.calendar.statusDone}</span>
      </span>
    );
  }
  if (status === "dropped") {
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink-faint text-ink-faint">
        <Icon d="M7 12h10" className="h-3 w-3" />
        <span className="sr-only">{t.calendar.statusDropped}</span>
      </span>
    );
  }
  return (
    <span className="h-5 w-5 shrink-0 rounded-full border-[1.5px] border-ink-faint">
      <span className="sr-only">{t.calendar.statusOpen}</span>
    </span>
  );
}
