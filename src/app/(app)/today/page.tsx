"use client";
// Hauptbildschirm "Today": heutige Aufgaben nach Uhrzeit, abhaken, bearbeiten.
// Kommt man über eine Mitteilung (…/today?task=123), erscheint die Aufgabe
// groß mit einem "Done ✓"-Knopf.

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { TASKS_CHANGED } from "@/components/AlarmOverlay";
import { useSession } from "@/components/AppShell";
import { startFocus } from "@/components/FocusTimer";
import { LaurelWreath } from "@/components/LaurelWreath";
import { AnimatePresence, Unfold, Words, m } from "@/components/motion";
import { TargetPicker } from "@/components/TargetPicker";
import { TaskSheet } from "@/components/TaskSheet";
import {
  AutoTextarea,
  Button,
  ButtonLink,
  Checkbox,
  ErrorText,
  Icon,
  Sheet,
  Spinner,
  Strike,
  Toast,
  icons,
  inputBase,
  taskInputBase,
} from "@/components/ui";
import { playTick, tapVibration } from "@/lib/alarmSound";
import { addTasks, fetchCurrentGoals, fetchTask, fetchTasksForDay, updateTask, type CurrentGoals } from "@/lib/data";
import { dayStatus, type DayStatus } from "@/lib/dayStatus";
import { fetchTargets, type TaskTarget } from "@/lib/docs";
import { setBadge } from "@/lib/platform";
import { parseSpokenTask } from "@/lib/spokenTask";
import { formatDayLong, formatDuration, formatTime, nextQuarterHour, nowIn, shiftDateKey, timeValue, todayKey } from "@/lib/time";
import type { Target, Task } from "@/lib/types";
import { usePageData } from "@/lib/useOnForeground";
import { speechLang, useSpeech } from "@/lib/useSpeech";
import { t } from "@/messages/en";

export default function TodayPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Today />
    </Suspense>
  );
}

type PartOfDay = "morning" | "afternoon" | "evening" | "night";

function partOfDay(hour: number): PartOfDay {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 22) return "evening";
  return "night";
}

function Today() {
  const { profile, displayName } = useSession();
  const tz = profile.timezone;
  const router = useRouter();
  const params = useSearchParams();
  const focusId = params.get("task");

  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [targets, setTargets] = useState<Record<string, TaskTarget>>({});
  const [goals, setGoals] = useState<CurrentGoals>({ week: [], month: null, year: null });
  const [editing, setEditing] = useState<Task | null>(null);
  const [focus, setFocus] = useState<Task | "missing" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [day, setDay] = useState(() => todayKey(tz));
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    const key = todayKey(tz);
    setDay(key);
    try {
      const [list, current] = await Promise.all([fetchTasksForDay(key, tz), fetchCurrentGoals(tz)]);
      setTasks(list);
      setGoals(current);
      setNow(Date.now());
      setError(null);
      setBadge(list.filter((x) => x.status === "open").length);
      setTargets(await fetchTargets(list.map((x) => x.id)));
    } catch {
      setError(t.common.offline);
    }
  }, [tz]);

  usePageData(load);

  // Wenn der Alarm-Bildschirm eine Aufgabe erledigt/verschiebt: Liste neu laden.
  useEffect(() => {
    const onChanged = () => void load();
    window.addEventListener(TASKS_CHANGED, onChanged);
    return () => window.removeEventListener(TASKS_CHANGED, onChanged);
  }, [load]);

  // Uhr jede halbe Minute weiterdrehen, damit die Statuskarte mit der Zeit mitgeht.
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(tick);
  }, []);

  // Aufgabe aus der Mitteilung laden.
  useEffect(() => {
    if (!focusId) return;
    fetchTask(focusId)
      .then((task) => setFocus(task ?? "missing"))
      .catch(() => setFocus("missing"));
  }, [focusId]);

  function closeFocus() {
    setFocus(null);
    router.replace("/today");
  }

  async function toggle(task: Task) {
    const status = task.status === "done" ? "open" : "done";
    setTasks((list) => list?.map((x) => (x.id === task.id ? { ...x, status } : x)) ?? null);
    try {
      await updateTask(task.id, { status });
      await load();
    } catch {
      setError(t.common.error);
      await load();
    }
  }

  async function focusAction(action: "done" | "snooze") {
    if (!focus || focus === "missing") return;
    try {
      if (action === "done") {
        playTick();
        tapVibration();
        await updateTask(focus.id, { status: "done" });
      } else {
        const res = await fetch("/api/tasks/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ taskId: focus.id, action: "snooze" }),
        });
        if (!res.ok) throw new Error();
        setToast(t.today.snoozed);
      }
      closeFocus();
      await load();
    } catch {
      setError(t.common.error);
    }
  }

  const part = partOfDay(nowIn(tz).getHours());
  const activeWeek = goals.week.filter((g) => g.status === "active");

  return (
    <div className="page space-y-7">
      <header>
        <p className="text-[13px] text-ink-soft">{formatDayLong(day)}</p>
        <h1 className="mt-2 font-display text-[56px] leading-[0.92] text-balance tracking-[-0.015em] [overflow-wrap:anywhere]">
          <Words text={t.greeting.line(t.greeting[part], displayName)} />
        </h1>
        {!displayName && (
          <Link href="/settings#name" className="mt-3 inline-block text-[13px] text-ink-soft underline underline-offset-4 hover:text-ink">
            {t.greeting.addName}
          </Link>
        )}
      </header>

      {tasks !== null && <StatusBlock status={dayStatus(tasks, now, profile.nag_interval_minutes * 60_000)} tz={tz} onDone={toggle} />}

      <QuickAdd
        tz={tz}
        day={day}
        onAdded={async (note) => {
          await load();
          if (note) setToast(note);
        }}
        onError={() => setError(t.common.error)}
      />

      <ErrorText>{error}</ErrorText>

      {tasks === null ? (
        <Spinner />
      ) : tasks.length === 0 ? null : (
        <TaskTable tasks={tasks} targets={targets} tz={tz} now={now} onToggle={toggle} onEdit={setEditing} />
      )}

      <div className="space-y-3 text-center">
        <ButtonLink href="/plan" variant="secondary" className="w-full">
          {t.today.planMyDay}
        </ButtonLink>
        <p className="text-[13px] text-ink-faint">{t.today.planHint}</p>
      </div>

      <Link href="/goals" data-ink="click" className="rule group block bg-canvas py-5">
        {goals.week.length === 0 && !goals.month ? (
          <span className="flex items-center justify-between font-display text-[21px]">
            {t.today.noGoals}
            <Icon d={icons.arrowRight} className="h-6 w-6 shrink-0 transition-transform duration-300 ease-ink group-hover:translate-x-1" />
          </span>
        ) : (
          <dl className="space-y-2">
            {goals.month && (
              <div className="flex items-baseline gap-4">
                <dt className="w-20 shrink-0 text-[13px] text-ink-soft">{t.today.monthGoal}</dt>
                <dd className="min-w-0 truncate font-display text-[21px] leading-tight">
                  <Strike on={goals.month.status === "done"}>{goals.month.title}</Strike>
                </dd>
              </div>
            )}
            {goals.week.length > 0 && (
              <div className="flex items-baseline gap-4">
                <dt className="w-20 shrink-0 text-[13px] text-ink-soft">{t.today.weekGoal}</dt>
                <dd className="min-w-0 truncate font-display text-[21px] leading-tight">
                  {(activeWeek.length > 0 ? activeWeek : goals.week).map((g) => g.title).join(", ")}
                </dd>
              </div>
            )}
          </dl>
        )}
      </Link>

      {editing && (
        <TaskSheet
          task={editing}
          target={targets[editing.id]?.target ?? null}
          tz={tz}
          weekGoals={activeWeek}
          onClose={() => setEditing(null)}
          onChanged={load}
        />
      )}

      {focus && (
        <Sheet open onClose={closeFocus} title={focus === "missing" ? t.common.error : formatTime(focus.scheduled_at, tz)}>
          {focus === "missing" ? (
            <p className="pb-4 text-ink-soft">{t.today.taskNotFound}</p>
          ) : (
            <div className="space-y-5">
              <p
                className={`font-display leading-[1.05] [overflow-wrap:anywhere] ${focus.title.length > 90 ? "text-[26px]" : "text-[40px]"}`}
              >
                {focus.title}
              </p>
              {focus.status === "done" ? (
                <p className="text-ink-soft">{t.today.allDone}</p>
              ) : (
                <>
                  {targets[focus.id] && (
                    <Button
                      size="lg"
                      className="h-20 w-full text-[20px]"
                      onClick={() => {
                        startFocus(focus, targets[focus.id]);
                        closeFocus();
                      }}
                    >
                      <Icon d={icons.play} />
                      {t.target.startWith(t.target.amount(targets[focus.id].target.type, targets[focus.id].target.amount))}
                    </Button>
                  )}
                  <Button
                    size="lg"
                    variant={targets[focus.id] ? "secondary" : "primary"}
                    className={`w-full ${targets[focus.id] ? "" : "h-20 text-[20px]"}`}
                    onClick={() => focusAction("done")}
                  >
                    {t.today.doneBig}
                  </Button>
                  <Button variant="secondary" className="w-full" onClick={() => focusAction("snooze")}>
                    {t.today.snooze}
                  </Button>
                </>
              )}
            </div>
          )}
        </Sheet>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

/** Schwarze Fläche über die ganze Breite: ein kurzer Satz, wie es um den Tag steht. */
function StatusBlock({ status, tz, onDone }: { status: DayStatus; tz: string; onDone: (task: Task) => void }) {
  const { kind, task, minutesLate, doneCount } = status;
  const s = t.status;
  // Lange Aufgaben hier kürzen, der ganze Text steht ja gleich darunter in der Liste.
  const name = task && task.title.length > 48 ? `${task.title.slice(0, 46).replace(/\s+\S*$/, "")} …` : (task?.title ?? "");
  let title: string;
  let line: string;
  if (kind === "empty") {
    title = s.emptyTitle;
    line = s.emptyLine;
  } else if (kind === "allDone" || !task) {
    title = s.allDoneTitle;
    line = s.allDoneLine;
  } else if (kind === "due") {
    title = s.dueTitle;
    line = minutesLate >= 1 ? s.late(name, minutesLate) : s.dueNow(name);
  } else if (kind === "late" || kind === "veryLate") {
    title = kind === "late" ? s.lateTitle : s.veryLateTitle;
    line = s.late(name, minutesLate);
  } else {
    title = doneCount > 0 ? s.progressTitle : s.onTrackTitle;
    const next = s.next(name, formatTime(task.scheduled_at, tz));
    line = doneCount > 0 ? `${s.doneCount(doneCount)} · ${next}` : next;
  }
  const urgent = task && (kind === "due" || kind === "late" || kind === "veryLate");

  return (
    <section
      data-own-motion=""
      aria-live="polite"
      className="wipe -mx-5 flex min-h-28 items-center gap-4 bg-primary px-5 py-5 text-on-primary"
    >
      <div className="min-w-0 flex-1">
        {/* key: neuer Satz = neue Bewegung */}
        <p key={title} className="font-display text-[34px] leading-[0.98]">
          <Words text={title} start={2} />
        </p>
        <p className="mt-2 text-[14px] leading-snug opacity-75 [overflow-wrap:anywhere]">{line}</p>
      </div>
      {kind === "allDone" && <LaurelWreath moving="grow" className="-my-1 h-[84px] w-[84px] shrink-0 text-leaf-flip" />}
      {urgent && (
        <Button
          variant="inverse"
          className="shrink-0"
          onClick={() => {
            playTick();
            tapVibration();
            onDone(task);
          }}
        >
          {s.done}
        </Button>
      )}
    </section>
  );
}

/**
 * Schnell eine Aufgabe hinzufügen: Titel + Uhrzeit + "+".
 * Mit dem Mikrofon kann man sie auch einsprechen ("Mathe um 16 Uhr") – Uhrzeit und
 * "morgen" werden erkannt und in die Felder übernommen, gespeichert wird erst mit "+".
 * Dasselbe passiert, wenn man so einen Satz tippt oder mit der Tastatur diktiert.
 */
function QuickAdd({
  tz,
  day,
  onAdded,
  onError,
}: {
  tz: string;
  day: string;
  onAdded: (note?: string) => Promise<void>;
  onError: () => void;
}) {
  const [title, setTitle] = useState("");
  const [time, setTime] = useState(() => nextQuarterHour(tz));
  const [tomorrow, setTomorrow] = useState(false);
  const [target, setTarget] = useState<Target | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const isPast = !tomorrow && title.trim() !== "" && time < timeValue(new Date(), tz);

  // Ruhig: zuerst nur das Feld. Tippt man hinein (oder steht schon Text drin), erscheinen
  // darunter Uhrzeit + "+" – der Text hat die volle Breite, man sieht lange Aufgaben ganz.
  // Zusammenklappen erst kurz nach dem Verlassen, damit ein Tipp auf Uhrzeit/Mikrofon
  // nicht ins Leere geht, weil sich die Anordnung gerade ändert.
  const [focused, setFocused] = useState(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** Satz zerlegen; nur übernehmen, wenn eine Uhrzeit/"morgen" drin war (oder es gesprochen wurde). */
  function applySpoken(text: string, always: boolean) {
    const now = nowIn(tz);
    const parsed = parseSpokenTask(text, now.getHours() * 60 + now.getMinutes(), speechLang());
    if (!always && !parsed.time && !parsed.tomorrow) return { title: text, time, tomorrow };
    const next = { title: parsed.title, time: parsed.time ?? time, tomorrow: tomorrow || parsed.tomorrow };
    setTitle(next.title);
    setTime(next.time);
    setTomorrow(next.tomorrow);
    return next;
  }

  const speech = useSpeech({
    onPartial: (text) => setTitle(text),
    onFinal: (text) => applySpoken(text, true),
  });

  function toggleMic() {
    if (speech.listening) return speech.stop();
    if (!speech.start()) inputRef.current?.focus(); // kein Support: Tastatur öffnen (dort ist ein Mikrofon)
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const v = applySpoken(title, false);
    if (!v.title.trim() || !v.time) return;
    setBusy(true);
    try {
      await addTasks([{ key: "quick", title: v.title, time: v.time, goal_id: null, target }], v.tomorrow ? shiftDateKey(day, 1) : day, tz);
      setTitle("");
      setTime(nextQuarterHour(tz));
      setTomorrow(false);
      setTarget(null);
      await onAdded(v.tomorrow ? t.voice.addedTomorrow : undefined);
    } catch {
      onError();
    } finally {
      setBusy(false);
    }
  }

  const hint = speech.listening
    ? t.voice.todayHint
    : speech.problem === "denied"
      ? t.voice.denied
      : speech.problem === "silent"
        ? t.voice.silent
        : speech.problem === "unsupported"
          ? t.voice.keyboard
          : null;

  const expanded = focused || title !== "" || tomorrow || target !== null || speech.listening;

  const timeAndAdd = (
    <>
      <input
        type="time"
        value={time}
        onChange={(e) => setTime(e.target.value)}
        aria-label={t.today.timeLabel}
        className={`${inputBase} h-11 w-[96px] shrink-0 tabular-nums`}
      />
      <Button
        type="submit"
        variant={title.trim() ? "primary" : "secondary"}
        disabled={busy || !title.trim()}
        aria-label={t.today.quickAdd}
        size="icon"
      >
        <Icon d="M12 5v14M5 12h14" />
      </Button>
    </>
  );

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      onFocus={() => {
        clearTimeout(blurTimer.current);
        setFocused(true);
      }}
      onBlur={() => {
        blurTimer.current = setTimeout(() => setFocused(false), 250);
      }}
    >
      <div className="relative">
        <AutoTextarea
          textareaRef={inputRef}
          value={title}
          onValue={(v) => {
            setTitle(v);
            speech.clearProblem();
          }}
          onEnter={() => formRef.current?.requestSubmit()}
          onBlur={() => title.trim() && !speech.listening && applySpoken(title, false)}
          placeholder={speech.listening ? t.voice.listening : t.today.quickAddPlaceholder}
          aria-label={t.today.titleLabel}
          maxLength={200}
          enterKeyHint="done"
          className={`${taskInputBase} w-full pr-12`}
        />
        <button
          type="button"
          onClick={toggleMic}
          aria-label={speech.listening ? t.voice.stop : t.voice.start}
          aria-pressed={speech.listening}
          className={`press absolute -right-2 top-0 flex h-11 w-11 items-center justify-center ${speech.listening ? "mic-live bg-leaf text-on-leaf" : "text-ink"}`}
        >
          <Icon d={icons.mic} className="h-[21px] w-[21px]" />
        </button>
      </div>
      <Unfold open={expanded}>
        <div className="flex items-center gap-3 pt-3">
          <div className="min-w-0 flex-1">
            {tomorrow && (
              <button
                type="button"
                onClick={() => setTomorrow(false)}
                aria-label={t.voice.backToToday}
                className="press flex h-9 items-center gap-1.5 bg-leaf px-3 text-[13px] font-medium text-on-leaf"
              >
                {t.voice.tomorrow}
                <Icon d="M6 6l12 12M18 6L6 18" className="h-3 w-3" />
              </button>
            )}
          </div>
          {timeAndAdd}
        </div>
        <div className="pb-0.5 pt-3">
          <TargetPicker value={target} onChange={setTarget} />
        </div>
      </Unfold>
      {isPast && <p className="mt-2 text-[13px] text-ink-soft">{t.plan.pastTime}</p>}
      {hint && (
        <p className="mt-2 text-[13px] leading-relaxed text-ink-soft" aria-live="polite">
          {hint}
        </p>
      )}
    </form>
  );
}

/** Unter dem Titel: Start-Knopf für Timer/Zähler – bei erledigten Aufgaben nur, was geschafft wurde. */
function TargetLine({ task, progress }: { task: Task; progress: TaskTarget }) {
  const { target, secs, count } = progress;
  const goal = t.target.amount(target.type, target.amount);
  if (task.status === "done") {
    const did = target.type === "time" ? (secs > 0 ? formatDuration(secs) : goal) : `${count || target.amount}×`;
    return <p className="mt-0.5 text-[13px] tabular-nums text-ink-faint">{did}</p>;
  }
  const left = Math.ceil(target.amount - secs / 60);
  let label = goal;
  if (target.type === "time" && secs >= 60 && left > 0) label = t.target.timeLeft(left);
  if (target.type === "count" && count > 0 && count < target.amount) label = t.target.countSoFar(count, target.amount);
  return (
    <button
      type="button"
      data-ink=""
      aria-label={`${t.target.startWith(label)} – ${task.title}`}
      onClick={(e) => {
        e.stopPropagation();
        startFocus(task, progress);
      }}
      className="press mt-2 inline-flex h-9 items-center gap-1.5 border border-ink bg-canvas pl-2.5 pr-3.5 text-[13px] font-medium tabular-nums"
    >
      <Icon d={icons.play} className="h-3.5 w-3.5 fill-current" />
      {label}
    </button>
  );
}

const ROW = "grid grid-cols-[64px_minmax(0,1fr)_36px] gap-x-3";

/**
 * Die Aufgaben des Tages als Tabelle: Uhrzeit | Aufgabe | Erledigt.
 * Alles nach Uhrzeit, Erledigtes bleibt an seinem Platz (durchgestrichen) –
 * so sieht man den ganzen Tag auf einen Blick. Antippen der Zeile öffnet "Bearbeiten".
 * Kein <table>, weil Tabellen-Zeilen nicht weich auf- und zuklappen können; die Rollen
 * (role="row" …) sagen Vorlese-Programmen trotzdem, dass es eine Tabelle ist.
 */
function TaskTable({
  tasks,
  targets,
  tz,
  now,
  onToggle,
  onEdit,
}: {
  tasks: Task[];
  targets: Record<string, TaskTarget>;
  tz: string;
  now: number;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
}) {
  return (
    <div role="table" aria-label={t.today.colTask} data-own-motion="" className="unroll border-b border-ink">
      <div role="row" className={`${ROW} border-b border-ink pb-2 text-[13px] text-ink-soft`}>
        <span role="columnheader">{t.today.colTime}</span>
        <span role="columnheader">{t.today.colTask}</span>
        <span role="columnheader" className="text-right">
          {t.today.colDone}
        </span>
      </div>
      <div role="rowgroup">
        <AnimatePresence initial={false}>
          {tasks.map((task) => {
            const isDone = task.status === "done";
            // Offen und Uhrzeit schon vorbei → Uhrzeit umgekehrt (weiß auf schwarz), damit man es sofort sieht.
            const isLate = !isDone && new Date(task.scheduled_at).getTime() <= now;
            return (
              <m.div
                key={task.id}
                role="row"
                layout="position"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 38 }}
                data-ink="click"
                onClick={() => onEdit(task)}
                className="cursor-pointer overflow-hidden border-t border-line-soft bg-canvas first:border-t-0"
              >
                <div className={`${ROW} py-4`}>
                  <span role="cell" className={`font-display text-[21px] leading-[26px] tabular-nums ${isDone ? "text-ink-faint" : ""}`}>
                    <span className={isLate ? "bg-primary px-1.5 text-on-primary" : ""}>{formatTime(task.scheduled_at, tz)}</span>
                  </span>
                  <span role="cell" className="min-w-0">
                    <button
                      type="button"
                      className="block w-full text-left font-display text-[21px] leading-[26px] [overflow-wrap:anywhere]"
                    >
                      <Strike on={isDone}>{task.title}</Strike>
                    </button>
                    {targets[task.id] && <TargetLine task={task} progress={targets[task.id]} />}
                  </span>
                  <span role="cell" data-ink-stop="" className="flex justify-end pr-0.5 pt-px" onClick={(e) => e.stopPropagation()}>
                    <Checkbox checked={isDone} onChange={() => onToggle(task)} label={isDone ? t.today.markOpen : t.today.markDone} />
                  </span>
                </div>
              </m.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
