"use client";
// "Clear your head": Gedanken aufschreiben, später sortieren.
// Die Gedanken liegen NUR auf diesem Gerät (localStorage), nicht in der Datenbank und nicht auf
// einem Server. Erst wenn man einen Gedanken zur Aufgabe oder zum Wochenziel macht, wird sein Text
// wie jede andere Aufgabe bzw. jedes andere Ziel im Konto gespeichert.

import { useSyncExternalStore } from "react";
import { readBackup, removeBackup, writeBackup } from "@/lib/thoughtsBackup";
import { dateKey, formatDayLong, formatTime, todayKey } from "@/lib/time";
import { t } from "@/messages/en";

/** Offen: unsorted, idea, worry. Abgehakt: task (zur Aufgabe gemacht), goal (zum Ziel gemacht), done. */
export type OpenStatus = "unsorted" | "idea" | "worry";
export type ThoughtStatus = OpenStatus | "task" | "goal" | "done";

export type Thought = {
  id: string;
  text: string;
  at: string; // Datum + Uhrzeit, UTC
  status: ThoughtStatus;
  /** Tag, an dem man ihn im Sonntagsrückblick behalten hat – dann fragt der Rückblick nicht gleich wieder. */
  kept?: string;
};

export const MAX_THOUGHT = 1000;

const NONE: Thought[] = [];
const listKey = (userId: string) => `laurive:thoughts:${userId}`;
const draftKey = (userId: string) => `laurive:thought-draft:${userId}`;
const revKey = (userId: string) => `laurive:thoughts-rev:${userId}`; // wann zuletzt geändert, zum Vergleich mit der Sicherheitskopie

export const isOpen = (x: Thought) => x.status === "unsorted" || x.status === "idea" || x.status === "worry";

// ---------- Lesen ----------

// Zuletzt gelesene Liste merken: React braucht dieselbe Liste zurück, solange sich nichts geändert hat.
let cache: { key: string; raw: string | null; list: Thought[] } = { key: "", raw: null, list: NONE };

function read(userId: string): Thought[] {
  const key = listKey(userId);
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {}
  if (cache.key === key && cache.raw === raw) return cache.list;
  let list = NONE;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) list = parsed as Thought[];
  } catch {}
  cache = { key, raw, list };
  return list;
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // in einem anderen Fenster geändert
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Alle Gedanken, neueste zuerst. Aktualisiert sich von selbst. */
export function useThoughts(userId: string): Thought[] {
  return useSyncExternalStore(
    subscribe,
    () => read(userId),
    () => NONE,
  );
}

// ---------- Ändern ----------

/** false = ließ sich nicht speichern (Speicher voll oder vom Browser gesperrt). */
function write(userId: string, change: (list: Thought[]) => Thought[]): boolean {
  try {
    window.localStorage.setItem(listKey(userId), JSON.stringify(change(read(userId))));
  } catch {
    return false;
  }
  backUp(userId);
  listeners.forEach((listener) => listener());
  return true;
}

function backUp(userId: string) {
  const rev = Date.now();
  try {
    window.localStorage.setItem(revKey(userId), String(rev));
    writeBackup(userId, {
      rev,
      list: window.localStorage.getItem(listKey(userId)),
      draft: window.localStorage.getItem(draftKey(userId)),
    });
  } catch {}
}

/** Beim Öffnen der App: Ist die Sicherheitskopie neuer (nach einem Absturz), gilt sie. */
export async function recoverThoughts(userId: string) {
  const copy = await readBackup(userId);
  try {
    if (!copy || copy.rev <= Number(window.localStorage.getItem(revKey(userId)) ?? 0)) return;
    if (copy.list) window.localStorage.setItem(listKey(userId), copy.list);
    if (copy.draft) window.localStorage.setItem(draftKey(userId), copy.draft);
    else window.localStorage.removeItem(draftKey(userId));
    window.localStorage.setItem(revKey(userId), String(copy.rev));
  } catch {}
  listeners.forEach((listener) => listener());
}

const patch = (userId: string, id: string, change: (x: Thought) => Thought) =>
  write(userId, (list) => list.map((x) => (x.id === id ? change(x) : x)));

export function addThought(userId: string, text: string): boolean {
  const thought: Thought = {
    id: crypto.randomUUID(),
    text: text.trim().slice(0, MAX_THOUGHT),
    at: new Date().toISOString(),
    status: "unsorted",
  };
  return write(userId, (list) => [thought, ...list]);
}

export const editThought = (userId: string, id: string, text: string) =>
  patch(userId, id, (x) => ({ ...x, text: text.trim().slice(0, MAX_THOUGHT) || x.text }));

export const sortThought = (userId: string, id: string, status: OpenStatus) => patch(userId, id, (x) => ({ ...x, status }));

/** Erledigt oder losgelassen: verschwindet aus der Übersicht (ausgeblendet, nicht gelöscht). */
export const closeThought = (userId: string, id: string, status: "task" | "goal" | "done") => patch(userId, id, (x) => ({ ...x, status }));

/** Rückgängig: der Gedanke ist wieder genau so wie vorher. */
export const restoreThought = (userId: string, before: Thought) => patch(userId, before.id, () => before);

export const keepThought = (userId: string, id: string, day: string) => patch(userId, id, (x) => ({ ...x, kept: day }));

export const deleteThought = (userId: string, id: string) => write(userId, (list) => list.filter((x) => x.id !== id));

/** Beim Löschen des Kontos: nichts auf dem Gerät zurücklassen. */
export function clearThoughts(userId: string) {
  try {
    window.localStorage.removeItem(listKey(userId));
    window.localStorage.removeItem(draftKey(userId));
    window.localStorage.removeItem(revKey(userId));
  } catch {}
  removeBackup(userId);
  listeners.forEach((listener) => listener());
}

// ---------- Angefangener Text ----------
// Schließt man das Schreibfeld (oder beendet das iPhone die App) mitten im Satz, ist der Text beim nächsten Mal noch da.

export function readDraft(userId: string): string {
  try {
    return window.localStorage.getItem(draftKey(userId)) ?? "";
  } catch {
    return "";
  }
}

export function saveDraft(userId: string, text: string) {
  try {
    if (text) window.localStorage.setItem(draftKey(userId), text);
    else window.localStorage.removeItem(draftKey(userId));
  } catch {}
  backUp(userId);
}

// ---------- Anzeige ----------

/** "Today, 14:32" oder "Friday, Dec 18, 14:32" */
export function thoughtTime(x: Thought, tz: string): string {
  const day = dateKey(x.at, tz);
  return `${day === todayKey(tz) ? t.days.today : formatDayLong(day)}, ${formatTime(x.at, tz)}`;
}
