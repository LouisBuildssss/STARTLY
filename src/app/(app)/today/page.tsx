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
import { TargetPicker } from "@/components/TargetPicker";
import { TaskSheet } from "@/components/TaskSheet";
import { AutoTextarea, Button, ButtonLink, Checkbox, Display, ErrorText, Icon, Sheet, Spinner, Toast, icons, inputBase, taskInputBase } from "@/components/ui";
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

const GREETING_KEY = "laurive:last-greeting";
let greetingDecision: { at: number; fresh: boolean } | null = null;

/**
 * Große Begrüßung (Text schwebt herein, Himmel blendet ein) höchstens alle 20 Minuten –
 * sonst nervt es beim Hin-und-her-Wechseln der Tabs. Die kurze Merk-Variable fängt
 * ab, dass React im Entwicklungsmodus alles doppelt aufruft.
 */
function freshGreeting(): boolean {
  if (typeof window === "undefined") return false;
  const now = Date.now();
  if (greetingDecision && now - greetingDecision.at < 3000) return greetingDecision.fresh;
  let last = 0;
  try {
    last = Number(window.localStorage.getItem(GREETING_KEY) ?? 0);
  } catch {}
  const fresh = now - last > 20 * 60_000;
  if (fresh) {
    try {
      window.localStorage.setItem(GREETING_KEY, String(now));
    } catch {}
  }
  greetingDecision = { at: now, fresh };
  return fresh;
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
  const [greet] = useState(freshGreeting);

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
    <div className="space-y-6">
      {/* Himmel oben – Farbe je nach Tageszeit */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 top-0 -z-10 h-[440px] ${greet ? "sky-in" : ""}`}
        style={{ background: `linear-gradient(to bottom, var(--color-sky-${part}) 0%, var(--color-canvas) 100%)` }}
      />
      <header className="space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-accent-ink">{formatDayLong(day)}</p>
        <Display className={`text-[46px] [overflow-wrap:anywhere] ${greet ? "greet-in" : ""}`}>
          {t.greeting.line(t.greeting[part], displayName)}
        </Display>
        {!displayName && (
          <Link href="/settings#name" className="inline-block text-[13px] font-medium text-accent-ink underline-offset-4 hover:underline">
            {t.greeting.addName}
          </Link>
        )}
      </header>

      {tasks !== null && (
        <StatusCard
          status={dayStatus(tasks, now, profile.nag_interval_minutes * 60_000)}
          tz={tz}
          onDone={toggle}
        />
      )}

      <Link href="/goals" className="group block rounded-3xl border border-line bg-card px-5 py-4 transition-colors hover:border-ink-faint">
        {goals.week.length === 0 && !goals.month ? (
          <span className="flex items-center justify-between text-[14px] text-ink-soft">
            {t.today.noGoals}
            <Icon d={icons.arrowRight} className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        ) : (
          <dl className="space-y-1.5 text-[14px]">
            {goals.month && (
              <div className="flex items-baseline gap-3">
                <dt className="w-[92px] shrink-0 text-[11px] font-medium uppercase tracking-[0.14em] text-accent-ink">{t.today.monthGoal}</dt>
                <dd className={`min-w-0 truncate font-display text-[18px] leading-tight ${goals.month.status === "done" ? "text-ink-faint line-through" : ""}`}>{goals.month.title}</dd>
              </div>
            )}
            {goals.week.length > 0 && (
              <div className="flex items-baseline gap-3">
                <dt className="w-[92px] shrink-0 text-[11px] font-medium uppercase tracking-[0.14em] text-accent-ink">{t.today.weekGoal}</dt>
                <dd className="min-w-0 truncate font-display text-[18px] leading-tight">{(activeWeek.length > 0 ? activeWeek : goals.week).map((g) => g.title).join(" · ")}</dd>
              </div>
            )}
          </dl>
        )}
      </Link>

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

      <div className="space-y-2 pt-2 text-center">
        <ButtonLink href="/plan" variant="secondary" className="w-full">
          {t.today.planMyDay}
        </ButtonLink>
        <p className="text-[12px] text-ink-faint">{t.today.planHint}</p>
      </div>

      {editing && (
        <TaskSheet task={editing} target={targets[editing.id]?.target ?? null} tz={tz} weekGoals={activeWeek} onClose={() => setEditing(null)} onChanged={load} />
      )}

      {focus && (
        <Sheet open onClose={closeFocus} title={focus === "missing" ? t.common.error : formatTime(focus.scheduled_at, tz)}>
          {focus === "missing" ? (
            <p className="pb-4 text-ink-soft">{t.today.taskNotFound}</p>
          ) : (
            <div className="space-y-5">
              <p className={`font-display leading-[1.05] [overflow-wrap:anywhere] ${focus.title.length > 90 ? "text-[24px]" : "text-[34px]"}`}>{focus.title}</p>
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

/** Ein kurzer Satz, wie es um den Tag steht. */
function StatusCard({
  status,
  tz,
  onDone,
}: {
  status: DayStatus;
  tz: string;
  onDone: (task: Task) => void;
}) {
  const { kind, task, minutesLate, doneCount } = status;
  const s = t.status;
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
    line = minutesLate >= 1 ? s.late(task.title, minutesLate) : s.dueNow(task.title);
  } else if (kind === "late" || kind === "veryLate") {
    title = kind === "late" ? s.lateTitle : s.veryLateTitle;
    line = s.late(task.title, minutesLate);
  } else {
    title = doneCount > 0 ? s.progressTitle : s.onTrackTitle;
    const next = s.next(task.title, formatTime(task.scheduled_at, tz));
    line = doneCount > 0 ? `${s.doneCount(doneCount)} · ${next}` : next;
  }
  const urgent = task && (kind === "due" || kind === "late" || kind === "veryLate");

  return (
    <section aria-live="polite" className="flex items-center gap-3 rounded-3xl bg-stage px-5 py-4 text-on-stage">
      <div className="min-w-0 flex-1">
        <p className="font-display text-[22px] leading-tight text-accent">{title}</p>
        <p className="mt-0.5 text-[13px] text-on-stage/75 [overflow-wrap:anywhere]">{line}</p>
      </div>
      {urgent && (
        <Button
          size="sm"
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
        className={`${inputBase} h-11 w-[100px] shrink-0 bg-canvas px-2.5 tabular-nums`}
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
      className="rounded-3xl border border-line bg-card p-3"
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
          className={`${taskInputBase} w-full bg-canvas pl-4 pr-11`}
        />
        <button
          type="button"
          onClick={toggleMic}
          aria-label={speech.listening ? t.voice.stop : t.voice.start}
          aria-pressed={speech.listening}
          className={`absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
            speech.listening ? "mic-live bg-accent text-on-accent" : "text-ink-soft hover:bg-subtle hover:text-ink"
          }`}
        >
          <Icon d={icons.mic} className="h-[18px] w-[18px]" />
        </button>
      </div>
      {expanded && (
        <div className="mt-2 flex items-center gap-2">
          <div className="min-w-0 flex-1 pl-1">
            {tomorrow && (
              <button
                type="button"
                onClick={() => setTomorrow(false)}
                aria-label={t.voice.backToToday}
                className="flex h-7 items-center gap-1.5 rounded-full bg-tint px-3 text-[12px] font-medium text-ink"
              >
                {t.voice.tomorrow}
                <Icon d="M6 6l12 12M18 6L6 18" className="h-3 w-3" />
              </button>
            )}
          </div>
          {timeAndAdd}
        </div>
      )}
      {expanded && (
        <div className="mt-2 border-t border-line-soft pt-2">
          <TargetPicker value={target} onChange={setTarget} />
        </div>
      )}
      {isPast && <p className="mt-2 px-1 text-[12px] text-warn-ink">{t.plan.pastTime}</p>}
      {hint && (
        <p className="mt-2 px-1 text-[12px] leading-relaxed text-ink-soft" aria-live="polite">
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
    return <p className="mt-1 text-[13px] tabular-nums text-ink-faint">{did}</p>;
  }
  const left = Math.ceil(target.amount - secs / 60);
  let label = goal;
  if (target.type === "time" && secs >= 60 && left > 0) label = t.target.timeLeft(left);
  if (target.type === "count" && count > 0 && count < target.amount) label = t.target.countSoFar(count, target.amount);
  return (
    <button
      type="button"
      aria-label={`${t.target.startWith(label)} – ${task.title}`}
      onClick={(e) => {
        e.stopPropagation();
        startFocus(task, progress);
      }}
      className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full border border-accent-line pl-3 pr-4 text-[13px] font-medium tabular-nums text-accent-ink transition-colors hover:bg-subtle"
    >
      <Icon d={icons.play} className="h-3.5 w-3.5 fill-current" />
      {label}
    </button>
  );
}

/**
 * Die Aufgaben des Tages als Tabelle: Uhrzeit | Aufgabe | Erledigt.
 * Alles nach Uhrzeit, Erledigtes bleibt an seinem Platz (durchgestrichen) –
 * so sieht man den ganzen Tag auf einen Blick. Antippen der Zeile öffnet "Bearbeiten".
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
  const head = "py-3 text-[11px] font-medium uppercase tracking-[0.14em] text-accent-ink";
  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-card">
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr className="border-b border-accent-line">
            <th scope="col" className={`${head} w-[76px] pl-5 text-left`}>
              {t.today.colTime}
            </th>
            <th scope="col" className={`${head} px-4 text-left`}>
              {t.today.colTask}
            </th>
            <th scope="col" className={`${head} w-[68px] pr-5 text-right`}>
              {t.today.colDone}
            </th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => {
            const isDone = task.status === "done";
            // Offen und Uhrzeit schon vorbei → Uhrzeit in Rot, damit man es sofort sieht.
            const isLate = !isDone && new Date(task.scheduled_at).getTime() <= now;
            const timeColor = isDone ? "text-ink-faint" : isLate ? "text-late" : "text-ink";
            return (
              <tr key={task.id} onClick={() => onEdit(task)} className="cursor-pointer border-t border-line-soft align-top first:border-t-0 hover:bg-subtle/60">
                <td className={`py-3.5 pl-5 font-display text-[19px] leading-6 tabular-nums ${timeColor}`}>{formatTime(task.scheduled_at, tz)}</td>
                <td className="border-l border-line-soft px-4 py-3.5">
                  <button
                    type="button"
                    className={`block w-full text-left font-display text-[19px] leading-6 [overflow-wrap:anywhere] ${isDone ? "text-ink-faint line-through decoration-1" : ""}`}
                  >
                    {task.title}
                  </button>
                  {targets[task.id] && <TargetLine task={task} progress={targets[task.id]} />}
                </td>
                <td className="py-3.5 pr-5" onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-end">
                    <Checkbox checked={isDone} onChange={() => onToggle(task)} label={isDone ? t.today.markOpen : t.today.markDone} />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
