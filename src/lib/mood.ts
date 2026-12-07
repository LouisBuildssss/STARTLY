// Wie geht es dem Laurive-Gesicht gerade? Das hängt nur von den heutigen Aufgaben ab:
// alles erledigt = stolz, eine Aufgabe ist fällig = besorgt, liegt sie länger als der
// Alarm-Abstand herum = traurig (der Kranz verliert Blätter), ab dem Dreifachen = sauer.

import type { Mood } from "@/components/LauriveFace";
import type { Task } from "@/lib/types";

export type FaceState = {
  mood: Mood;
  /** Die Aufgabe, um die es gerade geht (fällig/verspätet oder als Nächstes dran). */
  task: Task | null;
  /** Minuten seit der geplanten Uhrzeit (nur bei fälligen Aufgaben). */
  minutesLate: number;
  doneCount: number;
  empty: boolean;
};

function isSnoozed(task: Task, now: number) {
  return !!task.snoozed_until && Date.parse(task.snoozed_until) > now;
}

/** Wurde die Aufgabe erst nach ihrer Uhrzeit eingetragen, zählt die Verspätung ab dem Eintragen. */
function lateSince(task: Task) {
  return Math.max(Date.parse(task.scheduled_at), Date.parse(task.created_at));
}

/** Klingelt für diese Aufgabe gerade der Vollbild-Alarm? */
export function isAlarming(task: Task, now: number, intervalMs: number): boolean {
  const start = Date.parse(task.scheduled_at);
  const created = Date.parse(task.created_at);
  return (
    task.status === "open" &&
    now >= start + intervalMs &&
    now - start < 12 * 60 * 60_000 &&
    // Aufgaben, die erst nach ihrer Uhrzeit eingetragen wurden, lösen keinen Alarm aus.
    start >= created - 5 * 60_000 &&
    !isSnoozed(task, now)
  );
}

export function faceState(tasks: Task[], now: number, intervalMs: number): FaceState {
  const open = tasks.filter((x) => x.status === "open").sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const doneCount = tasks.filter((x) => x.status === "done").length;
  const base = { doneCount, empty: tasks.length === 0, minutesLate: 0 };

  if (tasks.length === 0) return { ...base, mood: "calm", task: null };
  if (open.length === 0) return { ...base, mood: "proud", task: null };

  // Die am längsten liegen gebliebene, fällige Aufgabe bestimmt die Stimmung.
  // Geschlummerte Aufgaben sind noch nicht erledigt – das Gesicht bleibt dann besorgt.
  const due = open.filter((x) => Date.parse(x.scheduled_at) <= now);
  if (due.length > 0) {
    const task = due.find((x) => !isSnoozed(x, now)) ?? due[0];
    const waited = now - lateSince(task);
    const minutesLate = Math.max(0, Math.floor((now - Date.parse(task.scheduled_at)) / 60_000));
    let mood: Mood = "worried";
    if (!isSnoozed(task, now) && waited >= 3 * intervalMs) mood = "angry";
    else if (!isSnoozed(task, now) && waited >= intervalMs) mood = "sad";
    return { ...base, mood, task, minutesLate };
  }

  return { ...base, mood: doneCount > 0 ? "happy" : "calm", task: open[0] };
}
