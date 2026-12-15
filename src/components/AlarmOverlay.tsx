"use client";
// Vollbild-Alarm: Ist eine Aufgabe nach dem eingestellten Abstand (Standard 10 Min)
// noch offen, übernimmt dieser Bildschirm die ganze App – mit eigenem Alarm-Ton und
// (auf Android) Vibration. Weg geht er nur mit "Done", "Snooze 15 min" oder "Move to tomorrow".
// Läuft überall in der App (eingebaut in AppShell) und prüft regelmäßig die Uhrzeit.

import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/components/AppShell";
import { startFocus } from "@/components/FocusTimer";
import { LaurelWreath } from "@/components/LaurelWreath";
import { ErrorText, Icon, icons } from "@/components/ui";
import { playTick, startAlarmSound, startAlarmVibration, unlockAlarmSound, useAlarmSoundReady } from "@/lib/alarmSound";
import { fetchTasksForDay, moveTaskToNextDay, updateTask } from "@/lib/data";
import { isAlarming } from "@/lib/dayStatus";
import { fetchTargets, type TaskTarget } from "@/lib/docs";
import { formatTime, todayKey } from "@/lib/time";
import type { Task } from "@/lib/types";
import { usePageData } from "@/lib/useOnForeground";
import { t } from "@/messages/en";

/** Ereignis, mit dem sich Seiten gegenseitig sagen: Aufgaben haben sich geändert. */
export const TASKS_CHANGED = "laurive:tasks-changed";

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
  const { profile, alarmEnabled } = useSession();
  const tz = profile.timezone;
  const [tasks, setTasks] = useState<Task[]>([]);
  const [now, setNow] = useState(() => Date.now());
  /** Timer/Zähler der Aufgabe, die gerade klingelt (falls sie einen hat). */
  const [progress, setProgress] = useState<{ taskId: string; value: TaskTarget } | null>(null);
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

  const alarming = tasks
    .filter((task) => isAlarming(task, now))
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  // Alarm in den Einstellungen ausgeschaltet → kein Vollbild, kein Ton.
  const current = alarmEnabled ? (alarming[0] ?? null) : null;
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

  useEffect(() => {
    if (!currentId) return;
    let cancelled = false;
    fetchTargets([currentId])
      .then((all) => {
        if (!cancelled) setProgress(all[currentId] ? { taskId: currentId, value: all[currentId] } : null);
      })
      .catch(() => {}); // dann eben ohne Start-Knopf
    return () => {
      cancelled = true;
    };
  }, [currentId]);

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
  const target = progress?.taskId === task.id ? progress.value : null;

  function start() {
    if (!target) return;
    startFocus(task, target);
    // Hier sofort ausblenden; die Erinnerungen hält der Timer selbst an.
    const quiet = new Date(now + 10 * 60_000).toISOString();
    setTasks((list) => list.map((x) => (x.id === task.id ? { ...x, snoozed_until: quiet } : x)));
  }
  const minutesLate = Math.max(0, Math.floor((now - Date.parse(task.scheduled_at)) / 60_000));
  // Lange Aufgaben: kleinere Schrift und kleinerer Kranz, damit möglichst alles auf den Bildschirm passt.
  const long = task.title.length > 90;
  const titleSize = task.title.length <= 40 ? "text-[46px]" : long ? "text-[26px]" : "text-[34px]";

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="alarm-title"
      className="fixed inset-0 z-[60] flex flex-col bg-stage px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+env(safe-area-inset-top))] text-on-stage"
    >
      {/*
        Knöpfe stehen IMMER unten und sind immer erreichbar. Nur der Bereich mit Kranz und
        Aufgabe darüber scrollt, falls der Text sehr lang ist (vorher schob er die Knöpfe weg).
      */}
      <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col">
        <div className="flex items-center gap-3">
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-on-stage opacity-60" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-on-stage" />
          </span>
          <span className="text-[13px] font-semibold uppercase tracking-[0.2em]">{t.alarm.label}</span>
        </div>

        <div className="-mx-2 my-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2">
          <div className={`flex min-h-full flex-col items-center justify-center text-center ${long ? "gap-5" : "gap-8"}`}>
            <div className={`relative flex shrink-0 items-center justify-center text-accent ${long ? "h-24 w-24" : "h-44 w-44"}`}>
              <span className="absolute inset-2 animate-ping rounded-full border-2 border-on-stage/30" />
              <LaurelWreath className={long ? "relative h-20 w-20" : "relative h-40 w-40"} />
            </div>
            <div className="space-y-3">
              <h2 id="alarm-title" className={`font-display ${titleSize} leading-[1.05] [overflow-wrap:anywhere]`}>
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
                className="rounded-full border border-on-stage/30 px-5 py-2.5 text-[14px] font-medium"
              >
                {t.alarm.soundOn}
              </button>
            )}
          </div>
        </div>

        <div className="shrink-0 space-y-2.5">
          {error && (
            <div className="rounded-2xl bg-card px-4 py-2">
              <ErrorText>{error}</ErrorText>
            </div>
          )}
          {target && (
            <button
              type="button"
              disabled={busy}
              onClick={start}
              className="flex h-16 w-full items-center justify-center gap-2 rounded-full bg-accent text-[17px] font-semibold text-on-accent transition-opacity disabled:opacity-60"
            >
              <Icon d={icons.play} />
              {t.target.startWith(t.target.amount(target.target.type, target.target.amount))}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              playTick();
              act(() => updateTask(task.id, { status: "done" }));
            }}
            className={`flex w-full items-center justify-center rounded-full transition-opacity disabled:opacity-60 ${
              target ? "h-14 border border-on-stage/30 text-[15px] font-medium" : "h-16 bg-accent text-[17px] font-semibold text-on-accent"
            }`}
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
            className="flex h-14 w-full items-center justify-center rounded-full border border-on-stage/30 text-[15px] font-medium transition-opacity disabled:opacity-60"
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
