"use client";
// Hauptbildschirm "Today": heutige Aufgaben nach Uhrzeit, abhaken, bearbeiten.
// Im Eingabefeld kann man einen anderen Tag wählen; dann zeigt die Tabelle diesen Tag
// (auch direkt erreichbar über …/today?day=2026-12-21, z. B. aus dem Kalender).
// Kommt man über eine Mitteilung (…/today?task=123), erscheint die Aufgabe
// groß mit einem "Done ✓"-Knopf.

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { TASKS_CHANGED } from "@/components/AlarmOverlay";
import { useSession } from "@/components/AppShell";
import { DayStrip } from "@/components/DayStrip";
import { startFocus } from "@/components/FocusTimer";
import { GoalLine, GoalPicker } from "@/components/GoalChain";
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
  keepFocus,
  inputBase,
  taskInputBase,
} from "@/components/ui";
import { playTick, tapVibration } from "@/lib/alarmSound";
import { addTasks, fetchCurrentGoals, fetchGoalTree, fetchTask, fetchTasksForDay, updateTask, type CurrentGoals } from "@/lib/data";
import { dayStatus, type DayStatus } from "@/lib/dayStatus";
import { fetchTargets, type TaskTarget } from "@/lib/docs";
import { goalChain, goalOptions, type GoalMap } from "@/lib/goalChain";
import { MAX_HABITS, habitTask } from "@/lib/habit";
import { addHabit, fetchToday, isOver } from "@/lib/habits";
import { setBadge } from "@/lib/platform";
import { parseSpokenTask } from "@/lib/spokenTask";
import { formatDayLong, formatDuration, formatTime, hourAfter, nextQuarterHour, nowIn, shiftDateKey, todayKey } from "@/lib/time";
import type { Goal, Habit, Target, Task } from "@/lib/types";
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

type DayData = { tasks: Task[]; targets: Record<string, TaskTarget> };

function Today() {
  const { profile, displayName } = useSession();
  const tz = profile.timezone;
  const router = useRouter();
  const params = useSearchParams();
  const focusId = params.get("task");
  const dayParam = params.get("day");

  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [targets, setTargets] = useState<Record<string, TaskTarget>>({});
  const [goals, setGoals] = useState<CurrentGoals>({ week: [], month: null, year: null });
  // Alle geladenen Ziele (auch ältere, an denen eine Aufgabe hängt) – für die Ziel-Kette unter den Aufgaben.
  const [goalMap, setGoalMap] = useState<GoalMap>(() => new Map());
  const [editing, setEditing] = useState<Task | null>(null);
  const [focus, setFocus] = useState<Task | "missing" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [day, setDay] = useState(() => todayKey(tz));
  const [now, setNow] = useState(() => Date.now());
  const [habits, setHabits] = useState<Habit[]>([]);

  // Gewählter Tag. Steht ein neuer Tag in der Adresse (aus dem Kalender), gilt der.
  const [picked, setPicked] = useState({ param: dayParam, day: dayParam });
  if (picked.param !== dayParam) setPicked({ param: dayParam, day: dayParam });
  const valid = !!picked.day && /^\d{4}-\d{2}-\d{2}$/.test(picked.day) && picked.day > day && picked.day <= shiftDateKey(day, 365);
  const shownDay = valid ? picked.day! : day;
  const other = shownDay !== day;
  const [otherDays, setOtherDays] = useState<Record<string, DayData>>({});
  const pickDay = (key: string) => setPicked({ param: dayParam, day: key });

  // Geht man auf eine andere Seite und kommt zurück, steht wieder heute da.
  useEffect(() => () => setPicked((p) => ({ param: p.param, day: p.param })), []);

  const load = useCallback(async () => {
    setDay(todayKey(tz));
    try {
      const [{ tasks: list, habits: all }, current] = await Promise.all([fetchToday(tz), fetchCurrentGoals(tz)]);
      setTasks(list);
      setHabits(all);
      setGoals(current);
      setNow(Date.now());
      setError(null);
      setBadge(list.filter((x) => x.status === "open").length);
      const [found, tree] = await Promise.all([
        fetchTargets(list.map((x) => x.id)),
        fetchGoalTree(
          list.map((x) => x.goal_id),
          [...current.week, current.month, current.year],
        ),
      ]);
      setTargets(found);
      setGoalMap((map) => new Map([...map, ...tree]));
    } catch {
      setError(t.common.offline);
    }
  }, [tz]);

  usePageData(load);

  const loadOther = useCallback(async () => {
    if (!other) return;
    try {
      const list = await fetchTasksForDay(shownDay, tz);
      const [found, tree] = await Promise.all([fetchTargets(list.map((x) => x.id)), fetchGoalTree(list.map((x) => x.goal_id))]);
      setGoalMap((map) => new Map([...map, ...tree]));
      setOtherDays((days) => ({ ...days, [shownDay]: { tasks: list, targets: found } }));
    } catch {
      setError(t.common.offline);
    }
  }, [other, shownDay, tz]);

  usePageData(loadOther);

  const reload = useCallback(async () => {
    await Promise.all([load(), loadOther()]);
  }, [load, loadOther]);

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
    const change = (list: Task[]) => list.map((x): Task => (x.id === task.id ? { ...x, status } : x));
    setTasks((list) => list && change(list));
    setOtherDays((days) => (days[shownDay] ? { ...days, [shownDay]: { ...days[shownDay], tasks: change(days[shownDay].tasks) } } : days));
    try {
      await updateTask(task.id, { status });
      await reload();
    } catch {
      setError(t.common.error);
      await reload();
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
  const choices = goalOptions(goals);

  return (
    <div className="page space-y-7">
      <header>
        <p className="text-[15px] text-ink-soft">{formatDayLong(day)}</p>
        <h1 className="mt-2 font-display text-[42px] leading-[0.92] text-balance tracking-[-0.015em] [overflow-wrap:anywhere]">
          <Words text={t.greeting.line(t.greeting[part], displayName)} />
        </h1>
        {!displayName && (
          <Link href="/settings#name" className="mt-3 inline-block text-[15px] text-ink-soft underline underline-offset-4 hover:text-ink">
            {t.greeting.addName}
          </Link>
        )}
      </header>

      {tasks !== null && <StatusBlock status={dayStatus(tasks, now, profile.nag_interval_minutes * 60_000)} tz={tz} onDone={toggle} />}

      <QuickAdd
        tz={tz}
        today={day}
        day={shownDay}
        onDay={pickDay}
        canAddHabit={habits.length < MAX_HABITS}
        goalOptions={choices}
        onAdded={async (note) => {
          await reload();
          if (note) setToast(note);
        }}
        onError={() => setError(t.common.error)}
      />

      <ErrorText>{error}</ErrorText>

      {other ? (
        <OtherDay
          day={shownDay}
          data={otherDays[shownDay]}
          habits={habits}
          goals={goalMap}
          tz={tz}
          now={now}
          onToggle={toggle}
          onEdit={setEditing}
        />
      ) : tasks === null ? (
        <Spinner />
      ) : tasks.length === 0 ? null : (
        <TaskTable tasks={tasks} targets={targets} goals={goalMap} tz={tz} now={now} onToggle={toggle} onEdit={setEditing} />
      )}

      <div className="space-y-3 text-center">
        <ButtonLink href={other ? `/plan?day=${shownDay}` : "/plan"} variant="secondary" className="w-full">
          {t.today.planMyDay}
        </ButtonLink>
        <p className="text-[15px] text-ink-faint">{t.today.planHint}</p>
      </div>

      <Link href="/goals" data-ink="click" className="group block bg-canvas py-5">
        {goals.week.length === 0 && !goals.month ? (
          <span className="flex items-center justify-between font-display text-[21px]">
            {t.today.noGoals}
            <Icon d={icons.arrowRight} className="h-6 w-6 shrink-0 transition-transform duration-300 ease-ink group-hover:translate-x-1" />
          </span>
        ) : (
          <dl className="space-y-2">
            {goals.month && (
              <div className="flex items-baseline gap-4">
                <dt className="w-20 shrink-0 text-[15px] text-ink-soft">{t.today.monthGoal}</dt>
                <dd className="min-w-0 truncate font-display text-[21px] leading-tight">
                  <Strike on={goals.month.status === "done"}>{goals.month.title}</Strike>
                </dd>
              </div>
            )}
            {goals.week.length > 0 && (
              <div className="flex items-baseline gap-4">
                <dt className="w-20 shrink-0 text-[15px] text-ink-soft">{t.today.weekGoal}</dt>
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
          target={(targets[editing.id] ?? otherDays[shownDay]?.targets[editing.id])?.target ?? null}
          tz={tz}
          goalOptions={choices}
          goals={goalMap}
          onClose={() => setEditing(null)}
          onChanged={reload}
        />
      )}

      {focus && (
        <Sheet open onClose={closeFocus} title={focus === "missing" ? t.common.error : formatTime(focus.scheduled_at, tz)}>
          {focus === "missing" ? (
            <p className="pb-4 text-ink-soft">{t.today.taskNotFound}</p>
          ) : (
            <div className="space-y-5">
              <p
                className={`font-display leading-[1.05] [overflow-wrap:anywhere] ${focus.title.length > 90 ? "text-[26px]" : "text-[30px]"}`}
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
        <p key={title} className="font-display text-[27px] leading-[0.98]">
          <Words text={title} start={2} />
        </p>
        <p className="mt-2 text-[15px] leading-snug opacity-75 [overflow-wrap:anywhere]">{line}</p>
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

/** Ein anderer Tag: seine Aufgaben, dazu blass die Gewohnheiten, die an dem Tag von selbst dazukommen. */
function OtherDay({
  day,
  data,
  habits,
  ...table
}: {
  day: string;
  data: DayData | undefined;
  habits: Habit[];
  goals: GoalMap;
  tz: string;
  now: number;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
}) {
  const there = new Set(data?.tasks.map((x) => x.id));
  const coming = habits
    .filter((h) => h.from <= day)
    .map((h) => habitTask(h, day, table.tz))
    .filter((x) => !there.has(x.id));
  return (
    <section>
      <h2 className="mb-4 font-display text-[25px] leading-none">{formatDayLong(day)}</h2>
      {!data ? (
        <Spinner />
      ) : data.tasks.length + coming.length === 0 ? (
        <p className="text-[15px] text-ink-soft">{t.today.nothingYet}</p>
      ) : (
        <TaskTable key={day} tasks={data.tasks} coming={coming} targets={data.targets} {...table} />
      )}
    </section>
  );
}

/**
 * Schnell eine Aufgabe hinzufügen: Titel + Tag + Uhrzeit + "+". Mit "Every day" wird es eine Gewohnheit.
 * Mit dem Mikrofon kann man sie auch einsprechen ("Mathe am Montag um 16 Uhr") – Uhrzeit, Tag und
 * "jeden Tag" werden erkannt und in die Felder übernommen, gespeichert wird erst mit "+".
 * Dasselbe passiert, wenn man so einen Satz tippt oder mit der Tastatur diktiert.
 */
function QuickAdd({
  tz,
  today,
  day,
  onDay,
  canAddHabit,
  goalOptions,
  onAdded,
  onError,
}: {
  tz: string;
  today: string;
  day: string;
  onDay: (day: string) => void;
  canAddHabit: boolean;
  goalOptions: Goal[];
  onAdded: (note?: string) => Promise<void>;
  onError: () => void;
}) {
  const [title, setTitle] = useState("");
  // Selbst gewählte Uhrzeit, oder (mit "day") der Vorschlag nach der letzten Aufgabe an genau diesem Tag.
  const [picked, setPicked] = useState<{ time: string; day?: string } | null>(null);
  const pickedTime = picked && (!picked.day || picked.day === day) ? picked.time : null;
  // Sonst: heute die nächste Viertelstunde, an anderen Tagen 8 Uhr
  const time = pickedTime ?? (day === today ? nextQuarterHour(tz) : "08:00");
  const [daily, setDaily] = useState(false);
  const [target, setTarget] = useState<Target | null>(null);
  // Wofür ist die Aufgabe? Ein gestrichenes oder abgehaktes Ziel zählt nicht mehr als gewählt.
  const [goalPick, setGoalPick] = useState("");
  const goalId = goalOptions.some((g) => g.id === goalPick) ? goalPick : "";
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const isPast = day === today && title.trim() !== "" && time !== "" && isOver(time, tz);

  // Ruhig: zuerst nur das Feld. Tippt man hinein (oder steht schon Text drin), erscheinen
  // darunter Uhrzeit + "+" – der Text hat die volle Breite, man sieht lange Aufgaben ganz.
  // Zusammenklappen erst kurz nach dem Verlassen, damit ein Tipp auf Uhrzeit/Mikrofon
  // nicht ins Leere geht, weil sich die Anordnung gerade ändert.
  const [focused, setFocused] = useState(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** Satz zerlegen; nur übernehmen, wenn eine Uhrzeit oder ein Tag drin war (oder es gesprochen wurde). */
  function applySpoken(text: string, always: boolean) {
    const now = nowIn(tz);
    const parsed = parseSpokenTask(text, now.getHours() * 60 + now.getMinutes(), today, speechLang());
    if (!always && !parsed.time && !parsed.day && !parsed.daily) return { title: text, time, day, daily };
    const nextDay = parsed.day ?? day;
    const next = {
      title: parsed.title,
      time: parsed.time ?? pickedTime ?? (nextDay === today ? nextQuarterHour(tz) : "08:00"),
      day: nextDay,
      daily: daily || (parsed.daily && canAddHabit),
    };
    setTitle(next.title);
    if (parsed.time) setPicked({ time: parsed.time });
    if (nextDay !== day) onDay(nextDay);
    setDaily(next.daily);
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
      let note: string | undefined;
      if (v.daily) {
        const from = await addHabit({ title: v.title, time: v.time, target, day: v.day }, tz);
        note = from === today ? t.habits.added : t.habits.addedFrom(formatDayLong(from));
      } else {
        await addTasks([{ key: "quick", title: v.title, time: v.time, goal_id: goalId || null, target }], v.day, tz);
        if (v.day !== today) note = t.today.addedFor(formatDayLong(v.day));
      }
      setTitle("");
      // Der Tag bleibt gewählt: So sieht man die Aufgabe und kann gleich die nächste eintragen.
      setPicked(v.day === today ? null : { time: hourAfter(v.time), day: v.day });
      setDaily(false);
      setTarget(null);
      setGoalPick("");
      await onAdded(note);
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

  const expanded = focused || title !== "" || day !== today || daily || target !== null || goalId !== "" || speech.listening;

  const timeAndAdd = (
    <>
      <input
        type="time"
        value={time}
        onChange={(e) => setPicked({ time: e.target.value })}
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
        <div className="pt-3">
          <DayStrip today={today} value={day} onChange={onDay} />
        </div>
        <div className="flex items-center gap-3 pt-3">
          <div className="min-w-0 flex-1">
            {canAddHabit && (
              <button
                type="button"
                role="checkbox"
                aria-checked={daily}
                onMouseDown={keepFocus}
                onClick={() => setDaily(!daily)}
                className="press flex h-11 items-center gap-2.5 text-[15px]"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 items-center justify-center border-[1.5px] transition-colors ${daily ? "border-leaf bg-leaf text-on-leaf" : "border-ink"}`}
                >
                  {daily && <Icon d="M4.5 12.5l5 5L20 7" className="h-4 w-4" />}
                </span>
                {t.habits.everyDay}
              </button>
            )}
          </div>
          {timeAndAdd}
        </div>
        <div className="pb-0.5 pt-3">
          <TargetPicker value={target} onChange={setTarget} />
        </div>
        {/* Gewohnheiten gibt es jeden Tag, Wochenziele wechseln – deshalb nur bei einzelnen Aufgaben. */}
        {goalOptions.length > 0 && !daily && (
          <div className="flex pb-0.5 pt-2">
            <GoalPicker value={goalId} options={goalOptions} onChange={setGoalPick} />
          </div>
        )}
      </Unfold>
      {isPast && <p className="mt-2 text-[15px] text-ink-soft">{daily ? t.habits.timeOver : t.plan.pastTime}</p>}
      {hint && (
        <p className="mt-2 text-[15px] leading-relaxed text-ink-soft" aria-live="polite">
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
    return <p className="mt-0.5 text-[15px] tabular-nums text-ink-faint">{did}</p>;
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
      className="press mt-2 inline-flex h-9 items-center gap-1.5 border border-ink bg-canvas pl-2.5 pr-3.5 text-[15px] font-medium tabular-nums"
    >
      <Icon d={icons.play} className="h-3.5 w-3.5 fill-current" />
      {label}
    </button>
  );
}

const ROW = "grid grid-cols-[64px_minmax(0,1fr)_40px] gap-x-3";

/**
 * Die Aufgaben des Tages als Tabelle: Uhrzeit | Aufgabe | Erledigt.
 * Alles nach Uhrzeit, Erledigtes bleibt an seinem Platz (durchgestrichen) –
 * so sieht man den ganzen Tag auf einen Blick. Antippen der Zeile öffnet "Bearbeiten".
 * "coming" = Gewohnheiten an einem kommenden Tag: blass, weil es die Aufgaben erst an dem Tag gibt.
 * Kein <table>, weil Tabellen-Zeilen nicht weich auf- und zuklappen können; die Rollen
 * (role="row" …) sagen Vorlese-Programmen trotzdem, dass es eine Tabelle ist.
 */
function TaskTable({
  tasks,
  coming = [],
  targets,
  goals,
  tz,
  now,
  onToggle,
  onEdit,
}: {
  tasks: Task[];
  coming?: ReturnType<typeof habitTask>[];
  targets: Record<string, TaskTarget>;
  goals: GoalMap;
  tz: string;
  now: number;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
}) {
  const rows = [...tasks.map((task) => ({ task, habit: null })), ...coming.map((habit) => ({ task: null, habit }))].sort((a, b) =>
    (a.task ?? a.habit).scheduled_at.localeCompare((b.task ?? b.habit).scheduled_at),
  );
  return (
    <div role="table" aria-label={t.today.colTask} data-own-motion="" className="unroll border-b border-ink">
      <div role="row" className={`${ROW} border-b border-ink pb-2 text-[15px] text-ink-soft`}>
        <span role="columnheader">{t.today.colTime}</span>
        <span role="columnheader">{t.today.colTask}</span>
        <span role="columnheader" className="text-right">
          {t.today.colDone}
        </span>
      </div>
      <div role="rowgroup">
        <AnimatePresence initial={false}>
          {rows.map(({ task, habit }) => {
            if (!task) {
              return (
                <div key={habit.id} role="row" className={`${ROW} border-t border-line-soft py-4 text-ink-faint first:border-t-0`}>
                  <span role="cell" className="font-display text-[21px] leading-[26px] tabular-nums">
                    {formatTime(habit.scheduled_at, tz)}
                  </span>
                  <span role="cell" className="min-w-0 font-display text-[21px] leading-[26px] [overflow-wrap:anywhere]">
                    {habit.title}
                  </span>
                  <span role="cell" className="flex justify-end pr-0.5 pt-px">
                    <Icon d={icons.repeat} className="h-6 w-6" />
                    <span className="sr-only">{t.habits.everyDay}</span>
                  </span>
                </div>
              );
            }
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
                    <GoalLine chain={goalChain(task.goal_id, goals)} faint={isDone} className="mt-1" />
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
