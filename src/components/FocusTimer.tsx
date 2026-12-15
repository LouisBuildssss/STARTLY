"use client";
// Vollbild zu einer Aufgabe mit Ziel:
// - Timer ("25 min"): läuft rückwärts. Er rechnet mit der Uhrzeit, läuft also auch weiter,
//   wenn man das Handy sperrt oder die App kurz schließt.
// - Zähler ("30×", z. B. Liegestütze): jeder Tipp irgendwo auf den Bildschirm zählt 1.
//   Die Zeit läuft ab dem ersten Tipp und pausiert, wenn man 60 s nicht tippt.
// Am Ende wird die Aufgabe abgehakt und die Zeit für die Statistik gespeichert.
// Der laufende Stand liegt zusätzlich auf dem Gerät (localStorage): Beendet das iPhone die App
// im Hintergrund, geht nichts verloren. Eingebaut in AppShell, gestartet mit startFocus().

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { TASKS_CHANGED } from "@/components/AlarmOverlay";
import { useSession } from "@/components/AppShell";
import { LaurelWreath } from "@/components/LaurelWreath";
import { ErrorText, Icon, icons } from "@/components/ui";
import { playCount, playFinish, tapVibration, unlockAlarmSound } from "@/lib/alarmSound";
import { updateTask } from "@/lib/data";
import { logFocus, type TaskTarget } from "@/lib/docs";
import { formatClock, formatDuration, todayKey } from "@/lib/time";
import type { Target, Task } from "@/lib/types";
import { t } from "@/messages/en";

const START_FOCUS = "laurive:start-focus";

type Run = {
  taskId: string;
  title: string;
  target: Target;
  /** Schon in früheren Anläufen geschafft. */
  beforeSecs: number;
  beforeCount: number;
  day: string;
  /** Sekunden dieses Anlaufs bis zur letzten Pause (oder bis zum letzten Tipp). */
  secs: number;
  count: number;
  /** Läuft seit (Millisekunden) – null = steht gerade. */
  since: number | null;
};

type Finished = { title: string; type: Target["type"]; secs: number; count: number };

/** Von überall aus aufrufen (Today, Alarm): öffnet das Vollbild für diese Aufgabe. */
export function startFocus(task: Pick<Task, "id" | "title">, progress: TaskTarget) {
  unlockAlarmSound();
  window.dispatchEvent(new CustomEvent(START_FOCUS, { detail: { task, progress } }));
}

const COUNT_IDLE_MS = 60_000;
const SAME_TAP_MS = 180; // zwei Berührungen so kurz nacheinander sind ein Tipp (z. B. Nase bei Liegestützen)
const QUIET_REFRESH_MS = 5 * 60_000;

const secsTarget = (run: Run) => Math.max(0, run.target.amount * 60 - run.beforeSecs);

function elapsed(run: Run, now: number): number {
  if (run.since === null) return run.secs;
  const running = Math.max(0, now - run.since);
  if (run.target.type === "count") return run.secs + Math.min(running, COUNT_IDLE_MS) / 1000;
  return Math.min(run.secs + running / 1000, secsTarget(run));
}

function readRun(key: string): Run | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Run) : null;
  } catch {
    return null;
  }
}

/** Bildschirm an lassen, solange der Timer/Zähler offen ist (wo das Handy es erlaubt). */
function useScreenAwake(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped) void next.release();
        else lock = next;
      } catch {
        // z. B. Stromsparmodus – dann geht der Bildschirm eben aus, der Timer läuft trotzdem
      }
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [active]);
}

export function FocusTimer() {
  const { userId, profile, alarmEnabled } = useSession();
  const f = t.focus;
  const storageKey = `laurive:focus:${userId}`;
  const [run, setRun] = useState<Run | null>(() => readRun(storageKey));
  const [now, setNow] = useState(() => Date.now());
  const [finished, setFinished] = useState<Finished | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);
  const lastTap = useRef(0);

  useScreenAwake(run !== null);

  useEffect(() => {
    try {
      if (run) window.localStorage.setItem(storageKey, JSON.stringify(run));
      else window.localStorage.removeItem(storageKey);
    } catch {}
  }, [run, storageKey]);

  useEffect(() => {
    const onStart = (e: Event) => {
      const { task, progress } = (e as CustomEvent<{ task: Task; progress: TaskTarget }>).detail;
      const { target } = progress;
      // War das Ziel schon einmal erreicht, fängt es von vorne an.
      const again = target.type === "time" ? progress.secs >= target.amount * 60 : progress.count >= target.amount;
      setError(null);
      setFinished(null);
      setNow(Date.now());
      setRun({
        taskId: task.id,
        title: task.title,
        target,
        beforeSecs: again ? 0 : progress.secs,
        beforeCount: again ? 0 : progress.count,
        day: todayKey(profile.timezone),
        secs: 0,
        count: 0,
        since: target.type === "time" ? Date.now() : null,
      });
    };
    window.addEventListener(START_FOCUS, onStart);
    return () => window.removeEventListener(START_FOCUS, onStart);
  }, [profile.timezone]);

  const running = run !== null && run.since !== null;
  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(tick);
  }, [running]);

  // Solange man dran ist, kommen zu dieser Aufgabe keine Erinnerungen und kein Alarm.
  const keepQuiet = useEffectEvent(() => {
    if (!run) return;
    const left = run.target.type === "time" ? (secsTarget(run) - elapsed(run, Date.now())) * 1000 : 0;
    const until = new Date(Date.now() + Math.max(2 * QUIET_REFRESH_MS, left + 60_000)).toISOString();
    updateTask(run.taskId, { snoozed_until: until })
      .then(() => window.dispatchEvent(new Event(TASKS_CHANGED)))
      .catch(() => {}); // offline – nicht schlimm, in 5 Minuten noch einmal
  });
  const taskId = run?.taskId ?? null;
  useEffect(() => {
    if (!taskId) return;
    keepQuiet();
    const timer = window.setInterval(() => keepQuiet(), QUIET_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [taskId]);

  /** Speichern und schließen. done = Aufgabe abhaken, sonst nur für jetzt aufhören. */
  async function finish(done: boolean) {
    if (!run || saving.current) return;
    saving.current = true;
    const secs = Math.round(elapsed(run, Date.now()));
    setRun({ ...run, secs, since: null });
    setBusy(true);
    setError(null);
    try {
      await updateTask(
        run.taskId,
        done ? { status: "done" } : { snoozed_until: new Date(Date.now() + profile.nag_interval_minutes * 60_000).toISOString() },
      );
      // Zuletzt, damit bei einem Fehler davor nichts doppelt gezählt wird.
      if (run.count > 0 || (run.target.type === "time" && secs >= 5)) {
        await logFocus({ taskId: run.taskId, title: run.title, type: run.target.type, day: run.day, secs, count: run.count });
      }
      setRun(null);
      if (done) {
        playFinish(false);
        setFinished({ title: run.title, type: run.target.type, secs: run.beforeSecs + secs, count: run.beforeCount + run.count });
      }
      window.dispatchEvent(new Event(TASKS_CHANGED));
    } catch {
      setError(f.saveFailed);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  // Zeit abgelaufen → Ton, abhaken, speichern.
  const timeUp = run !== null && run.since !== null && run.target.type === "time" && elapsed(run, now) >= secsTarget(run);
  const onTimeUp = useEffectEvent(() => {
    playFinish(alarmEnabled);
    void finish(true);
  });
  useEffect(() => {
    if (!timeUp) return;
    const timer = window.setTimeout(() => onTimeUp(), 0);
    return () => window.clearTimeout(timer);
  }, [timeUp]);

  // Zähler: App im Hintergrund → Zeit anhalten (beim nächsten Tipp geht sie weiter).
  useEffect(() => {
    const onVisibility = () => {
      setNow(Date.now());
      if (document.visibilityState !== "hidden") return;
      setRun((r) => (r && r.target.type === "count" && r.since !== null ? { ...r, secs: elapsed(r, Date.now()), since: null } : r));
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  if (finished) {
    return (
      <div role="dialog" aria-modal="true" aria-label={f.doneTitle} className="fixed inset-0 z-[55] flex flex-col bg-stage px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+env(safe-area-inset-top))] text-on-stage">
        <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 text-center">
            <LaurelWreath className="h-36 w-36 text-accent" />
            <p className="font-display text-[46px] leading-none">{f.doneTitle}</p>
            <div className="space-y-1.5">
              <p className="line-clamp-3 font-display text-[22px] leading-tight [overflow-wrap:anywhere]">{finished.title}</p>
              <p className="text-[15px] text-accent">
                {finished.type === "time" ? f.doneTime(formatDuration(finished.secs)) : f.doneCount(finished.count, formatDuration(finished.secs))}
              </p>
            </div>
          </div>
          <button type="button" onClick={() => setFinished(null)} className="h-16 w-full shrink-0 rounded-full bg-accent text-[17px] font-semibold text-on-accent">
            {f.close}
          </button>
        </div>
      </div>
    );
  }

  if (!run) return null;

  const isCount = run.target.type === "count";
  const secs = elapsed(run, now);
  const total = isCount ? run.beforeCount + run.count : 0;
  const reached = isCount && total >= run.target.amount;
  const left = secsTarget(run) - secs;
  const progress = isCount ? Math.min(1, total / run.target.amount) : Math.min(1, (run.beforeSecs + secs) / (run.target.amount * 60));

  function tap() {
    if (!run || busy) return;
    const at = Date.now();
    if (at - lastTap.current < SAME_TAP_MS) return;
    lastTap.current = at;
    if (total + 1 === run.target.amount) playFinish(false);
    else playCount();
    tapVibration();
    setNow(at);
    setRun({ ...run, count: run.count + 1, secs: elapsed(run, at), since: at });
  }

  // Knöpfe dürfen nicht als Tipp zählen.
  const noCount = { onPointerDown: (e: React.PointerEvent) => e.stopPropagation() };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={run.title}
      onPointerDown={isCount ? (e) => e.button === 0 && tap() : undefined}
      className={`fixed inset-0 z-[55] flex select-none flex-col bg-stage px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(1.5rem+env(safe-area-inset-top))] text-on-stage [-webkit-touch-callout:none] ${isCount ? "cursor-pointer touch-none" : ""}`}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-accent">{isCount ? f.counterLabel : f.timerLabel}</span>
          <button
            type="button"
            {...noCount}
            disabled={busy}
            aria-label={f.stop}
            onClick={() => finish(false)}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-on-stage/70 transition-colors hover:bg-on-stage/10 hover:text-on-stage"
          >
            <Icon d="M6 6l12 12M18 6L6 18" />
          </button>
        </div>
        <p className="mt-2 line-clamp-3 text-center font-display text-[26px] leading-tight [overflow-wrap:anywhere]">{run.title}</p>

        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 py-4">
          <div className="relative flex aspect-square h-[min(100%,78vw,320px)] items-center justify-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" fill="none" aria-hidden="true">
              <circle cx="50" cy="50" r="48" stroke="currentColor" strokeWidth="1" className="text-on-stage/20" />
              {progress > 0 && (
                <circle
                  cx="50"
                  cy="50"
                  r="48"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  pathLength={1}
                  strokeDasharray={`${progress} 1`}
                  className="text-accent transition-[stroke-dasharray] duration-300"
                />
              )}
            </svg>
            {isCount ? (
              <div className="text-center" aria-live="polite">
                <p key={run.count} className={`font-display text-[128px] leading-none tabular-nums ${run.count > 0 ? "count-pop" : ""} ${reached ? "text-accent" : ""}`}>
                  {total}
                </p>
                <p className="mt-1 text-[15px] text-on-stage/60">{f.of(run.target.amount)}</p>
              </div>
            ) : (
              <div className="text-center">
                <p role="timer" className={`font-display leading-none tabular-nums ${left >= 3600 ? "text-[68px]" : "text-[88px]"}`}>
                  {formatClock(Math.ceil(left))}
                </p>
                <p className="mt-2 h-5 text-[14px] text-on-stage/60">{run.since === null && !busy ? f.paused : ""}</p>
              </div>
            )}
          </div>
          {isCount && (
            <p className={`text-[14px] ${reached ? "text-accent" : "text-on-stage/60"}`}>
              {reached ? f.reached : run.count === 0 ? f.tapHint : formatClock(secs)}
            </p>
          )}
        </div>

        <div className="shrink-0 space-y-3" {...noCount}>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2.5">
            {isCount ? (
              <button
                type="button"
                aria-label={f.undo}
                disabled={busy || run.count === 0}
                onClick={() => setRun({ ...run, count: run.count - 1 })}
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-on-stage/30 transition-opacity disabled:opacity-30"
              >
                <Icon d={icons.undo} className="h-6 w-6" />
              </button>
            ) : (
              left > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const at = Date.now();
                    setNow(at);
                    setRun(run.since === null ? { ...run, since: at } : { ...run, secs: elapsed(run, at), since: null });
                  }}
                  className="h-16 flex-1 rounded-full border border-on-stage/30 text-[16px] font-medium disabled:opacity-50"
                >
                  {run.since === null ? f.resume : f.pause}
                </button>
              )
            )}
            <button
              type="button"
              disabled={busy || (isCount && total === 0)}
              onClick={() => finish(true)}
              className="h-16 flex-1 rounded-full bg-accent text-[17px] font-semibold text-on-accent transition-opacity disabled:opacity-40"
            >
              {f.finish}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
