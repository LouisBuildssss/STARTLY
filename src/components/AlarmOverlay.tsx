"use client";
// Vollbild-Alarm: Ist eine Aufgabe nach dem eingestellten Abstand (Standard 10 Min)
// noch offen, übernimmt dieser Bildschirm die ganze App – mit eigenem Alarm-Ton und
// (auf Android) Vibration. Weg geht er nur mit "Done", "Snooze 15 min" oder "Move to tomorrow".
// Läuft überall in der App (eingebaut in AppShell) und prüft regelmäßig die Uhrzeit.

import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/components/AppShell";
import { ErrorText } from "@/components/ui";
import { startAlarmSound, startAlarmVibration, unlockAlarmSound, useAlarmSoundReady } from "@/lib/alarmSound";
import { fetchTasksForDay, moveTaskToNextDay, updateTask } from "@/lib/data";
import { formatTime, todayKey } from "@/lib/time";
import type { Task } from "@/lib/types";
import { usePageData } from "@/lib/useOnForeground";
import { t } from "@/messages/en";

/** Ereignis, mit dem sich Seiten gegenseitig sagen: Aufgaben haben sich geändert. */
export const TASKS_CHANGED = "laurive:tasks-changed";

function isAlarming(task: Task, now: number, intervalMs: number): boolean {
  const start = Date.parse(task.scheduled_at);
  const created = Date.parse(task.created_at);
  return (
    task.status === "open" &&
    now >= start + intervalMs &&
    now - start < 12 * 60 * 60_000 &&
    // Aufgaben, die erst nach ihrer Uhrzeit eingetragen wurden, lösen keinen Alarm aus.
    start >= created - 5 * 60_000 &&
    (!task.snoozed_until || Date.parse(task.snoozed_until) <= now)
  );
}

/** Gestapelte Alarm-Mitteilungen wegräumen, sobald man die App offen hat. */
async function clearDeliveredAlarms() {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    const list = (await registration?.getNotifications()) ?? [];
    list.filter((n) => n.tag.startsWith("alarm-") || n.tag.startsWith("task-")).forEach((n) => n.close());
  } catch {
    // nicht überall möglich – egal
  }
}

export function AlarmOverlay() {
  const { profile } = useSession();
  const tz = profile.timezone;
  const [tasks, setTasks] = useState<Task[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const soundReady = useAlarmSoundReady();

  const load = useCallback(async () => {
    try {
      setTasks(await fetchTasksForDay(todayKey(tz), tz));
      setNow(Date.now());
    } catch {
      // offline – beim nächsten Mal wieder
    }
  }, [tz]);

  usePageData(load);

  // Uhr alle 15 Sekunden weiterdrehen, Aufgaben jede Minute neu laden, auf Änderungen hören.
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 15_000);
    const refresh = window.setInterval(load, 60_000);
    const onChanged = () => void load();
    window.addEventListener(TASKS_CHANGED, onChanged);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(refresh);
      window.removeEventListener(TASKS_CHANGED, onChanged);
    };
  }, [load]);

  // Jede Berührung irgendwo in der App erlaubt später den Alarm-Ton.
  useEffect(() => {
    const unlock = () => unlockAlarmSound();
    window.addEventListener("pointerdown", unlock);
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  const intervalMs = profile.nag_interval_minutes * 60_000;
  const alarming = tasks
    .filter((task) => isAlarming(task, now, intervalMs))
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const current = alarming[0] ?? null;
  const currentId = current?.id ?? null;

  // Während der Alarm läuft: Ton (sobald erlaubt) und Vibration.
  useEffect(() => {
    if (!currentId) return;
    void clearDeliveredAlarms();
    const stopVibration = startAlarmVibration();
    const stopSound = soundReady ? startAlarmSound() : () => {};
    return () => {
      stopVibration();
      stopSound();
    };
  }, [currentId, soundReady]);

  if (!current) return null;

  async function act(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      window.dispatchEvent(new Event(TASKS_CHANGED));
      await load();
    } catch {
      setError(t.common.error);
    } finally {
      setBusy(false);
    }
  }

  const task = current;
  const minutesLate = Math.max(0, Math.floor((now - Date.parse(task.scheduled_at)) / 60_000));

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="alarm-title"
      className="fixed inset-0 z-[60] flex flex-col bg-primary px-6 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+env(safe-area-inset-top))] text-on-primary"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <div className="flex items-center gap-3">
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-on-primary opacity-60" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-on-primary" />
          </span>
          <span className="text-[13px] font-semibold uppercase tracking-[0.2em]">{t.alarm.label}</span>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
          <div className="relative flex h-36 w-36 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full border-2 border-on-primary/40" />
            <span className="absolute inset-3 rounded-full border border-on-primary/25" />
            <svg viewBox="0 0 24 24" className="h-14 w-14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9a6 6 0 1112 0c0 5 2 6.5 2 6.5H4S6 14 6 9zM10 19a2 2 0 004 0M3 5l2-2M21 5l-2-2" />
            </svg>
          </div>
          <div className="space-y-3">
            <h2 id="alarm-title" className="font-display text-[46px] leading-[1.02] [overflow-wrap:anywhere]">
              {task.title}
            </h2>
            <p className="text-[15px] opacity-80">
              {t.alarm.late(minutesLate)} · {t.alarm.planned(formatTime(task.scheduled_at, tz))}
            </p>
            {alarming.length > 1 && <p className="text-[13px] opacity-60">{t.alarm.more(alarming.length - 1)}</p>}
          </div>
          {!soundReady && (
            <button
              type="button"
              onClick={() => unlockAlarmSound()}
              className="rounded-full border border-on-primary/30 px-5 py-2.5 text-[14px] font-medium"
            >
              {t.alarm.soundOn}
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {error && (
            <div className="rounded-2xl bg-card px-4 py-2">
              <ErrorText>{error}</ErrorText>
            </div>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => act(() => updateTask(task.id, { status: "done" }))}
            className="flex h-16 w-full items-center justify-center rounded-full bg-card text-[17px] font-semibold text-ink transition-opacity disabled:opacity-60"
          >
            {t.alarm.done}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              act(async () => {
                const res = await fetch("/api/tasks/action", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ taskId: task.id, action: "snooze" }),
                });
                if (!res.ok) throw new Error("snooze failed");
              })
            }
            className="flex h-14 w-full items-center justify-center rounded-full border border-on-primary/30 text-[15px] font-medium transition-opacity disabled:opacity-60"
          >
            {t.alarm.snooze}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => act(() => moveTaskToNextDay(task))}
            className="flex h-11 w-full items-center justify-center text-[14px] opacity-70 transition-opacity hover:opacity-100 disabled:opacity-40"
          >
            {t.alarm.tomorrow}
          </button>
        </div>
      </div>
    </div>
  );
}
