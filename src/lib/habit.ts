// Gewohnheiten: einmal festgelegt, stehen sie jeden Tag von selbst auf Today.
// Hier nur, was App UND Server brauchen (reine Funktionen, kein Datenbank-Zugriff).
//
// Aus jeder Gewohnheit wird pro Tag eine ganz normale Aufgabe – so funktionieren Alarm,
// Erinnerungen, Timer und Statistik ohne Extra-Regeln. Die Aufgabe bekommt eine feste id aus
// Gewohnheit + Datum. Dadurch kann sie nie doppelt entstehen, auch wenn App und Server sie
// gleichzeitig anlegen, und man findet später alle Tage einer Gewohnheit wieder.

import { dateKey, shiftDateKey, toUtcIso } from "@/lib/time";
import type { Habit, Target, TaskStatus } from "@/lib/types";

/** Mehr wäre nicht mehr zu schaffen – und begrenzt, was der Server jeden Tag anlegt. */
export const MAX_HABITS = 10;

const KEY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "xxxxxxxx-xxxx-4xxx-xxxx-" der Gewohnheit + "0000" + "20261221" */
export function habitTaskId(habitId: string, day: string): string {
  return `${habitId.slice(0, 24)}0000${day.replaceAll("-", "")}`;
}

export function isHabitTask(taskId: string): boolean {
  return /^.{24}000020\d{6}$/.test(taskId);
}

/** Tag, zu dem die Aufgabe einer Gewohnheit gehört (auch wenn man ihre Uhrzeit geändert hat). */
export function habitTaskDay(taskId: string): string {
  const d = taskId.slice(-8);
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
}

function readTarget(value: unknown): Target | null {
  const x = value as Partial<Target> | null | undefined;
  if (!x || (x.type !== "time" && x.type !== "count")) return null;
  return typeof x.amount === "number" && x.amount >= 1 && x.amount <= 1000 ? { type: x.type, amount: Math.round(x.amount) } : null;
}

/** Zeile aus der Datenbank prüfen – das Feld "answers" ist frei, da könnte alles drinstehen. */
export function readHabit(row: { id: string; answers: unknown }): Habit | null {
  const a = row.answers as Partial<Habit> | null;
  const title = typeof a?.title === "string" ? a.title.trim().slice(0, 200) : "";
  if (!a || !title || typeof a.time !== "string" || !TIME.test(a.time) || typeof a.from !== "string" || !KEY.test(a.from)) return null;
  return { id: row.id, title, time: a.time, from: a.from, target: readTarget(a.target) };
}

/** Die Aufgabe, die eine Gewohnheit an diesem Tag ergibt. */
export function habitTask(habit: Habit, day: string, tz: string) {
  return { id: habitTaskId(habit.id, day), title: habit.title, scheduled_at: toUtcIso(day, habit.time, tz) };
}

/** Erster Tag: Ist die Uhrzeit am gewünschten Tag schon vorbei, geht es erst am nächsten los. */
export function habitStart(day: string, time: string, tz: string, now: number): string {
  const over = day === dateKey(now, tz) && Date.parse(toUtcIso(day, time, tz)) < now - 60_000;
  return over ? shiftDateKey(day, 1) : day;
}

/**
 * Wie viele Tage am Stück? Heute zählt mit, sobald abgehakt – vorher unterbricht es nichts.
 * Übersprungene Tage ("Skip today") zählen nicht, machen die Reihe aber auch nicht kaputt.
 */
export function habitStreak(days: Map<string, TaskStatus>, today: string, from: string): number {
  let streak = days.get(today) === "done" ? 1 : 0;
  for (let day = shiftDateKey(today, -1); day >= from; day = shiftDateKey(day, -1)) {
    const status = days.get(day);
    if (status === "done") streak++;
    else if (status !== "dropped") break;
  }
  return streak;
}
