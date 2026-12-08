// Wie steht es um den heutigen Tag? Daraus macht "Today" einen kurzen Satz
// (z. B. "All on track." oder "Math is 14 min late.") und entscheidet, ob der Alarm klingelt.

import type { Task } from "@/lib/types";

export type DayStatus = {
  kind: "empty" | "allDone" | "onTrack" | "due" | "late" | "veryLate";
  /** Die Aufgabe, um die es gerade geht (fällig/verspätet oder als Nächstes dran). */
  task: Task | null;
  /** Minuten seit der geplanten Uhrzeit (nur bei fälligen Aufgaben). */
  minutesLate: number;
  doneCount: number;
};

function isSnoozed(task: Task, now: number) {
  return !!task.snoozed_until && Date.parse(task.snoozed_until) > now;
}

/** Wurde die Aufgabe erst nach ihrer Uhrzeit eingetragen, zählt die Verspätung ab dem Eintragen. */
function lateSince(task: Task) {
  return Math.max(Date.parse(task.scheduled_at), Date.parse(task.created_at));
}

/** Klingelt für diese Aufgabe gerade der Vollbild-Alarm? (ab der Uhrzeit, bis sie erledigt ist) */
export function isAlarming(task: Task, now: number): boolean {
  const start = Date.parse(task.scheduled_at);
  const created = Date.parse(task.created_at);
  return (
    task.status === "open" &&
    now >= start &&
    now - start < 12 * 60 * 60_000 &&
    // Aufgaben, die erst nach ihrer Uhrzeit eingetragen wurden, lösen keinen Alarm aus.
    start >= created - 60_000 &&
    !isSnoozed(task, now)
  );
}

export function dayStatus(tasks: Task[], now: number, intervalMs: number): DayStatus {
  const open = tasks.filter((x) => x.status === "open").sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const doneCount = tasks.filter((x) => x.status === "done").length;
  const base = { doneCount, minutesLate: 0 };

  if (tasks.length === 0) return { ...base, kind: "empty", task: null };
  if (open.length === 0) return { ...base, kind: "allDone", task: null };

  // Die am längsten liegen gebliebene, fällige Aufgabe zählt.
  // Geschlummerte Aufgaben sind noch nicht erledigt – dann bleibt es bei "fällig".
  const due = open.filter((x) => Date.parse(x.scheduled_at) <= now);
  if (due.length > 0) {
    const task = due.find((x) => !isSnoozed(x, now)) ?? due[0];
    const waited = now - lateSince(task);
    const minutesLate = Math.max(0, Math.floor((now - Date.parse(task.scheduled_at)) / 60_000));
    let kind: DayStatus["kind"] = "due";
    if (!isSnoozed(task, now) && waited >= 3 * intervalMs) kind = "veryLate";
    else if (!isSnoozed(task, now) && waited >= intervalMs) kind = "late";
    return { ...base, kind, task, minutesLate };
  }

  return { ...base, kind: "onTrack", task: open[0] };
}
