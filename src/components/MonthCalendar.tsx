"use client";
// Kalender-Übersicht: ein ganzer Monat auf einen Blick. Jeder Tag zeigt, wie er lief:
// grün = alles erledigt, grüner Rahmen = mindestens die Hälfte, grau = weniger.
// Kommende Tage mit Aufgaben haben einen Punkt, heute ist unterstrichen.
// Tag antippen → Aufgaben dieses Tages. Heute und kommende Tage kann man von dort aus planen.

import { useEffect, useState, type CSSProperties } from "react";
import { Button, ButtonLink, Icon, Section, Sheet, Spinner } from "@/components/ui";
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

  const [dir, setDir] = useState(1); // Richtung, aus der der neue Monat hereinrückt
  function go(delta: number) {
    setDir(delta);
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
    <Section
      title={monthLabel(month)}
      right={
        <div className="-mr-3 flex">
          <Button variant="ghost" size="icon" aria-label={t.calendar.prev} onClick={() => go(-1)}>
            <Icon d="M15 5l-7 7 7 7" className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" aria-label={t.calendar.next} onClick={() => go(1)}>
            <Icon d="M9 5l7 7-7 7" className="h-4 w-4" />
          </Button>
        </div>
      }
    >
      <p className="-mt-1 mb-4 text-[15px] text-ink-soft">{stats ? t.calendar.summary(good, planned) : " "}</p>

      {failed ? (
        <p className="py-6 text-center text-[15px] text-ink-soft">{t.common.offline}</p>
      ) : (
        <div
          key={month}
          className={`slide-x grid grid-cols-7 gap-1 text-center transition-opacity ${stats ? "" : "opacity-40"}`}
          style={{ "--x": `${dir * 32}px` } as CSSProperties}
        >
          {WEEKDAYS.map((w) => (
            <span key={w} className="pb-1.5 text-[13px] text-ink-faint">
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
            if (p > 0 && d === p) look = "bg-leaf text-on-leaf";
            else if (s && p > 0 && dayCounts(s)) look = "shadow-[inset_0_0_0_1.5px_var(--color-leaf)] text-ink";
            else if (p > 0 && isPast) look = "bg-line-soft text-ink-soft";
            const upcoming = p > 0 && d < p && !isPast;
            return (
              <button
                key={key}
                type="button"
                onClick={() => openDay(key)}
                aria-label={`${formatDayLong(key)}${p ? `, ${t.calendar.dayDone(d, p)}` : ""}`}
                data-ink=""
                className={`press relative flex aspect-square items-center justify-center text-[15px] tabular-nums ${look.includes("bg-") ? "" : "bg-canvas"} ${look}`}
              >
                <span className={isToday ? "font-semibold underline decoration-2 underline-offset-4" : ""}>{Number(key.slice(8))}</span>
                {upcoming && <span className="absolute bottom-1 h-1 w-1 bg-current" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}

      {/* Legende */}
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[14px] text-ink-soft">
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 bg-leaf" aria-hidden="true" />
          {t.calendar.legendAll}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 border-[1.5px] border-leaf" aria-hidden="true" />
          {t.calendar.legendHalf}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 bg-line" aria-hidden="true" />
          {t.calendar.legendMissed}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-1 w-1 bg-ink" aria-hidden="true" />
          {t.calendar.legendPlanned}
        </li>
      </ul>

      <Sheet open={selected !== null} onClose={() => setSelected(null)} title={selected ? formatDayLong(selected) : ""}>
        {dayTasks === null ? (
          <Spinner />
        ) : dayTasks.length === 0 ? (
          <p className="pb-4 text-ink-soft">{t.calendar.nothing}</p>
        ) : (
          <ul className="pb-4">
            {dayTasks.map((task) => (
              <li key={task.id} className="flex items-center gap-3 py-3">
                <TaskStatusIcon status={task.status} />
                <span className="w-14 shrink-0 text-[15px] tabular-nums text-ink-faint">{formatTime(task.scheduled_at, tz)}</span>
                <span
                  className={`min-w-0 flex-1 font-display text-[21px] leading-[26px] [overflow-wrap:anywhere] ${task.status === "open" ? "" : "text-ink-faint"} ${
                    task.status === "dropped" ? "line-through" : ""
                  }`}
                >
                  {task.title}
                </span>
              </li>
            ))}
          </ul>
        )}
        {selected && selected >= today && (
          <ButtonLink href={selected === today ? "/today" : `/today?day=${selected}`} className="mt-2 w-full">
            {selected === today ? t.calendar.openToday : t.calendar.planDay}
          </ButtonLink>
        )}
      </Sheet>
    </Section>
  );
}

function TaskStatusIcon({ status }: { status: Task["status"] }) {
  if (status === "done") {
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center bg-leaf text-on-leaf">
        <Icon d="M5 12.5l4.5 4.5L19 7.5" className="h-3 w-3" />
        <span className="sr-only">{t.calendar.statusDone}</span>
      </span>
    );
  }
  if (status === "dropped") {
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center border-[1.5px] border-ink-faint text-ink-faint">
        <Icon d="M7 12h10" className="h-3 w-3" />
        <span className="sr-only">{t.calendar.statusDropped}</span>
      </span>
    );
  }
  return (
    <span className="h-5 w-5 shrink-0 border-[1.5px] border-ink">
      <span className="sr-only">{t.calendar.statusOpen}</span>
    </span>
  );
}
