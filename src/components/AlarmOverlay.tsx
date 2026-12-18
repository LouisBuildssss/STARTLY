"use client";
// Vollbild-Alarm: Ist eine Aufgabe nach dem eingestellten Abstand (Standard 10 Min)
// noch offen, übernimmt dieser Bildschirm die ganze App – mit eigenem Alarm-Ton und
// (auf Android) Vibration. Weg geht er nur mit "Done", "Snooze 15 min" oder "Move to tomorrow".
// Läuft überall in der App (eingebaut in AppShell) und prüft regelmäßig die Uhrzeit.

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useSession } from "@/components/AppShell";
import { startFocus } from "@/components/FocusTimer";
import { LaurelWreath } from "@/components/LaurelWreath";
import { Words } from "@/components/motion";
import { Button, Icon, icons } from "@/components/ui";
import { playTick, startAlarmSound, startAlarmVibration, unlockAlarmSound, useAlarmSoundReady } from "@/lib/alarmSound";
import { fetchGoalTree, fetchTasksForDay, moveTaskToNextDay, updateTask } from "@/lib/data";
import { isAlarming } from "@/lib/dayStatus";
import { fetchTargets, type TaskTarget } from "@/lib/docs";
import { chainText, goalChain } from "@/lib/goalChain";
import { isHabitTask } from "@/lib/habit";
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

/**
 * Ringe wie Schallwellen, die vom Kranz aus über den ganzen Bildschirm laufen.
 * Eigene Ebene hinter allem, weil der Kranz in einem Bereich steht, der scrollen kann und sie abschneiden würde.
 */
function AlarmRings({ around }: { around: RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const wreath = around.current;
    const rings = ref.current;
    if (!wreath || !rings) return;
    const place = () => {
      const box = wreath.getBoundingClientRect();
      rings.style.top = `${box.top + box.height / 2}px`;
    };
    const observer = new ResizeObserver(place);
    observer.observe(wreath);
    if (wreath.parentElement) observer.observe(wreath.parentElement);
    document.addEventListener("scroll", place, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("scroll", place, true);
    };
  }, [around]);
  return (
    <div ref={ref} aria-hidden="true" className="pointer-events-none absolute left-1/2">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="alarm-ring absolute -left-24 -top-24 h-48 w-48 rounded-full border border-on-stage"
          style={{ animationDelay: `${0.5 + i * 1.2}s` }}
        />
      ))}
    </div>
  );
}

export function AlarmOverlay() {
  const wreathRef = useRef<HTMLDivElement>(null);
  const { profile, alarmEnabled } = useSession();
  const tz = profile.timezone;
  const [tasks, setTasks] = useState<Task[]>([]);
  const [now, setNow] = useState(() => Date.now());
  /** Timer/Zähler der Aufgabe, die gerade klingelt (falls sie einen hat). */
  const [progress, setProgress] = useState<{ taskId: string; value: TaskTarget } | null>(null);
  /** Wofür die Aufgabe ist (Ziel-Kette) – gerade wenn es klingelt, soll man das sehen. */
  const [why, setWhy] = useState<{ taskId: string; text: string } | null>(null);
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

  const alarming = tasks.filter((task) => isAlarming(task, now)).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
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

  const currentGoal = current?.goal_id ?? null;
  useEffect(() => {
    if (!currentId || !currentGoal) return;
    let cancelled = false;
    fetchGoalTree([currentGoal])
      .then((goals) => {
        if (!cancelled) setWhy({ taskId: currentId, text: chainText(goalChain(currentGoal, goals), true) });
      })
      .catch(() => {}); // dann eben ohne
    return () => {
      cancelled = true;
    };
  }, [currentId, currentGoal]);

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
  const titleSize = task.title.length <= 40 ? "text-[60px]" : long ? "text-[28px]" : "text-[40px]";

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="alarm-title"
      className="iris fixed inset-0 z-[60] flex flex-col overflow-hidden bg-stage px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+env(safe-area-inset-top))] text-on-stage"
    >
      <AlarmRings around={wreathRef} />
      {/*
        Knöpfe stehen IMMER unten und sind immer erreichbar. Nur der Bereich mit Kranz und
        Aufgabe darüber scrollt, falls der Text sehr lang ist (vorher schob er die Knöpfe weg).
      */}
      <div className="relative mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col">
        <div className="flex items-center justify-between text-[15px]">
          <span className="bg-on-stage px-2.5 py-1 font-medium text-stage">{t.alarm.label}</span>
          <span className="opacity-80">{t.alarm.planned(formatTime(task.scheduled_at, tz))}</span>
        </div>

        <div className="-mx-2 my-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2">
          <div className={`flex min-h-full flex-col items-center justify-center text-center ${long ? "gap-5" : "gap-6"}`}>
            <div ref={wreathRef} className={`shrink-0 ${long ? "h-24 w-24" : "h-40 w-40"}`}>
              <LaurelWreath moving="grow" className="h-full w-full text-leaf-light" />
            </div>
            <div className="space-y-3">
              <h2
                id="alarm-title"
                key={task.id}
                className={`font-display ${titleSize} leading-[0.98] tracking-[-0.01em] [overflow-wrap:anywhere]`}
              >
                <Words text={task.title} start={4} />
              </h2>
              {why?.taskId === task.id && task.goal_id && why.text && (
                <p className="mx-auto line-clamp-2 max-w-[22rem] text-[16px] leading-snug [overflow-wrap:anywhere]">
                  <Icon d={icons.target} className="mr-1.5 inline-block h-4 w-4 -translate-y-px align-middle" />
                  {t.push.forGoal(why.text)}
                </p>
              )}
              <p className="text-[15px] opacity-80">{t.alarm.late(minutesLate)}</p>
              {alarming.length > 1 && <p className="text-[15px] opacity-60">{t.alarm.more(alarming.length - 1)}</p>}
            </div>
            {!soundReady && (
              <Button variant="stageOutline" size="sm" onClick={() => unlockAlarmSound()}>
                {t.alarm.soundOn}
              </Button>
            )}
          </div>
        </div>

        <div className="shrink-0 space-y-2.5">
          {error && (
            <p role="alert" className="pb-1 text-center text-[15px]">
              {error}
            </p>
          )}
          {target && (
            <Button variant="stage" size="lg" className="w-full" disabled={busy} onClick={start}>
              <Icon d={icons.play} />
              {t.target.startWith(t.target.amount(target.target.type, target.target.amount))}
            </Button>
          )}
          <Button
            variant={target ? "stageOutline" : "stage"}
            size="lg"
            className="w-full"
            disabled={busy}
            onClick={() => {
              playTick();
              act(() => updateTask(task.id, { status: "done" }));
            }}
          >
            {t.alarm.done}
          </Button>
          <Button
            variant="stageOutline"
            size="lg"
            className="w-full"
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
          >
            {t.alarm.snooze}
          </Button>
          <button
            type="button"
            disabled={busy}
            // Eine Gewohnheit kommt morgen sowieso wieder – sie wird nur für heute ausgelassen.
            onClick={() => act(() => (isHabitTask(task.id) ? updateTask(task.id, { status: "dropped" }) : moveTaskToNextDay(task)))}
            className="press flex h-11 w-full items-center justify-center text-[15px] underline underline-offset-4 disabled:opacity-40"
          >
            {isHabitTask(task.id) ? t.habits.skip : t.alarm.tomorrow}
          </button>
        </div>
      </div>
    </div>
  );
}
