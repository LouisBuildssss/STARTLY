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
import { RollingNumber, Words, m } from "@/components/motion";
import { Button, Icon, icons } from "@/components/ui";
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
  /** Ringe an den Stellen, an denen zuletzt getippt wurde. */
  const [rings, setRings] = useState<{ id: number; x: number; y: number }[]>([]);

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
      // Geschafft: Weiß öffnet sich aus der Mitte, darauf wächst der grüne Kranz.
      <div
        role="dialog"
        aria-modal="true"
        aria-label={f.doneTitle}
        className="iris fixed inset-0 z-[55] flex flex-col bg-on-stage px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+env(safe-area-inset-top))] text-stage"
      >
        <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-7 text-center">
            <LaurelWreath moving="grow" className="h-52 w-52 text-leaf-dark" />
            <p className="font-display text-[68px] leading-[0.9] tracking-[-0.02em]">
              <Words text={f.doneTitle} start={5} />
            </p>
            <div className="space-y-2">
              <p className="line-clamp-3 font-display text-[24px] leading-tight [overflow-wrap:anywhere]">{finished.title}</p>
              <p className="text-[15px] opacity-70">
                {finished.type === "time"
                  ? f.doneTime(formatDuration(finished.secs))
                  : f.doneCount(finished.count, formatDuration(finished.secs))}
              </p>
            </div>
          </div>
          <Button size="lg" className="w-full shrink-0 border-stage! bg-stage! text-on-stage!" onClick={() => setFinished(null)}>
            {f.close}
          </Button>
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

  function tap(x: number, y: number) {
    if (!run || busy) return;
    const at = Date.now();
    if (at - lastTap.current < SAME_TAP_MS) return;
    lastTap.current = at;
    if (total + 1 === run.target.amount) playFinish(false);
    else playCount();
    tapVibration();
    setNow(at);
    setRings((list) => [...list.slice(-5), { id: at, x, y }]);
    setRun({ ...run, count: run.count + 1, secs: elapsed(run, at), since: at });
  }

  // Knöpfe dürfen nicht als Tipp zählen.
  const noCount = { onPointerDown: (e: React.PointerEvent) => e.stopPropagation() };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={run.title}
      onPointerDown={isCount ? (e) => e.button === 0 && tap(e.clientX, e.clientY) : undefined}
      className={`iris fixed inset-0 z-[55] flex select-none flex-col overflow-hidden bg-stage px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(1.5rem+env(safe-area-inset-top))] text-on-stage [-webkit-touch-callout:none] ${isCount ? "cursor-pointer touch-none" : ""}`}
    >
      {rings.map((ring) => (
        <span
          key={ring.id}
          aria-hidden="true"
          onAnimationEnd={() => setRings((list) => list.filter((r) => r.id !== ring.id))}
          className="tap-ring pointer-events-none absolute h-72 w-72 rounded-full border border-on-stage opacity-0"
          style={{ left: ring.x, top: ring.y }}
        />
      ))}
      {/* Ziel erreicht: Grün flutet den ganzen Bildschirm, vom Zähler aus ("screen": Schwarz wird Grün, Weiß bleibt Weiß). */}
      <m.div
        aria-hidden="true"
        initial={false}
        animate={{ clipPath: reached ? "circle(120% at 50% 46%)" : "circle(0% at 50% 46%)" }}
        transition={{ duration: 0.8, ease: [0.6, 0, 0.2, 1] }}
        className="pointer-events-none absolute inset-0 z-10 bg-leaf-dark mix-blend-screen"
      />
      <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col">
        <div className="flex items-center justify-between">
          <span className="text-[15px]">{isCount ? f.counterLabel : f.timerLabel}</span>
          <button
            type="button"
            {...noCount}
            disabled={busy}
            aria-label={f.stop}
            onClick={() => finish(false)}
            className="press -mr-3 flex h-11 w-11 items-center justify-center"
          >
            <Icon d="M6 6l12 12M18 6L6 18" className="h-6 w-6" />
          </button>
        </div>
        <p className="mt-3 line-clamp-3 font-display text-[40px] leading-[0.98] tracking-[-0.01em] [overflow-wrap:anywhere]">{run.title}</p>

        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 py-4">
          <div className="relative flex aspect-square h-[min(100%,78vw,320px)] items-center justify-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" fill="none" aria-hidden="true">
              <circle cx="50" cy="50" r="48" stroke="currentColor" strokeWidth="0.4" opacity="0.45" />
              {progress > 0 && (
                <circle
                  cx="50"
                  cy="50"
                  r="48"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  pathLength={1}
                  strokeDasharray={progress >= 1 ? "1.02 0" : `${progress} 1`}
                  className={`transition-[stroke-dasharray,color] duration-500 ease-ink ${reached ? "text-on-stage" : "text-leaf-light"}`}
                />
              )}
            </svg>
            {isCount ? (
              <div className="text-center" aria-live="polite">
                <p className="font-display text-[150px] leading-[0.9] tabular-nums">
                  <RollingNumber value={total} />
                </p>
                <p className={`mt-1 text-[15px] ${reached ? "" : "text-on-stage/60"}`}>{f.of(run.target.amount)}</p>
              </div>
            ) : (
              <div className="text-center">
                <p role="timer" className={`font-display leading-none tabular-nums ${left >= 3600 ? "text-[76px]" : "text-[104px]"}`}>
                  {formatClock(Math.ceil(left))}
                </p>
                <p className="mt-2 h-5 text-[14px] text-on-stage/60">{run.since === null && !busy ? f.paused : ""}</p>
              </div>
            )}
          </div>
          {isCount && (
            <p className={`text-[15px] ${reached ? "" : "text-on-stage/60"}`}>
              {reached ? f.reached : run.count === 0 ? f.tapHint : formatClock(secs)}
            </p>
          )}
        </div>

        <div className="shrink-0 space-y-3" {...noCount}>
          {error && (
            <p role="alert" className="text-center text-[14px]">
              {error}
            </p>
          )}
          <div className="flex gap-2.5">
            {isCount ? (
              <Button
                variant="stageOutline"
                aria-label={f.undo}
                disabled={busy || run.count === 0}
                onClick={() => setRun({ ...run, count: run.count - 1 })}
                className="h-[60px]! w-[60px] shrink-0 px-0!"
              >
                <Icon d={icons.undo} className="h-6 w-6" />
              </Button>
            ) : (
              left > 0 && (
                <Button
                  variant="stageOutline"
                  size="lg"
                  disabled={busy}
                  onClick={() => {
                    const at = Date.now();
                    setNow(at);
                    setRun(run.since === null ? { ...run, since: at } : { ...run, secs: elapsed(run, at), since: null });
                  }}
                  className="flex-1"
                >
                  {run.since === null ? f.resume : f.pause}
                </Button>
              )
            )}
            <Button variant="stage" size="lg" disabled={busy || (isCount && total === 0)} onClick={() => finish(true)} className="flex-1">
              {f.finish}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
