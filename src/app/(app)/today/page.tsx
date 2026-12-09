"use client";
// Hauptbildschirm "Today": heutige Aufgaben nach Uhrzeit, abhaken, bearbeiten.
// Kommt man über eine Mitteilung (…/today?task=123), erscheint die Aufgabe
// groß mit einem "Done ✓"-Knopf.

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { TASKS_CHANGED } from "@/components/AlarmOverlay";
import { useSession } from "@/components/AppShell";
import { BuddyAvatar } from "@/components/BuddyAvatar";
import { detectLevelUp, LevelUpOverlay, type LevelUpEvent } from "@/components/LevelUp";
import { TaskSheet } from "@/components/TaskSheet";
import { AutoTextarea, Button, ButtonLink, Checkbox, Display, ErrorText, Icon, Sheet, Spinner, Toast, icons, inputBase } from "@/components/ui";
import { playTick, tapVibration } from "@/lib/alarmSound";
import type { BuddyStats } from "@/lib/buddyStats";
import { addTasks, fetchBuddyStats, fetchCurrentGoals, fetchTask, fetchTasksForDay, updateTask, type CurrentGoals } from "@/lib/data";
import { dayStatus, type DayStatus } from "@/lib/dayStatus";
import { setBadge } from "@/lib/platform";
import { parseSpokenTask } from "@/lib/spokenTask";
import { formatDayLong, formatTime, nextQuarterHour, nowIn, shiftDateKey, timeValue, todayKey } from "@/lib/time";
import type { Task } from "@/lib/types";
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
 * Große Begrüßung (Text schwebt herein, Buddy winkt) höchstens alle 20 Minuten –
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
  const { profile, userId, displayName } = useSession();
  const tz = profile.timezone;
  const router = useRouter();
  const params = useSearchParams();
  const focusId = params.get("task");

  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [goals, setGoals] = useState<CurrentGoals>({ week: [], month: null, year: null });
  const [editing, setEditing] = useState<Task | null>(null);
  const [focus, setFocus] = useState<Task | "missing" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [day, setDay] = useState(() => todayKey(tz));
  const [now, setNow] = useState(() => Date.now());
  const [buddy, setBuddy] = useState<BuddyStats | null>(null);
  const [cheer, setCheer] = useState(0); // zählt hoch, wenn etwas erledigt wird → Buddy jubelt
  const [settling, setSettling] = useState<string[]>([]); // gerade abgehakt, noch kurz in der offenen Liste
  const [levelUp, setLevelUp] = useState<LevelUpEvent | null>(null);
  const [greet] = useState(freshGreeting);

  const load = useCallback(async () => {
    const key = todayKey(tz);
    setDay(key);
    try {
      const [list, current, stats] = await Promise.all([fetchTasksForDay(key, tz), fetchCurrentGoals(tz), fetchBuddyStats().catch(() => null)]);
      setTasks(list);
      setGoals(current);
      setBuddy(stats);
      if (stats) {
        const up = detectLevelUp(userId, stats);
        if (up) setLevelUp(up);
      }
      setNow(Date.now());
      setError(null);
      setBadge(list.filter((x) => x.status === "open").length);
    } catch {
      setError(t.common.offline);
    }
  }, [tz, userId]);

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
    if (status === "done") {
      setCheer((c) => c + 1);
      // Kurz an Ort und Stelle lassen, damit man das Abhaken sieht – dann rutscht sie zu "Done".
      setSettling((s) => [...s, task.id]);
      window.setTimeout(() => setSettling((s) => s.filter((id) => id !== task.id)), 900);
    }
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
        setCheer((c) => c + 1);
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
  const open = tasks?.filter((x) => x.status === "open" || settling.includes(x.id)) ?? [];
  const done = tasks?.filter((x) => x.status === "done" && !settling.includes(x.id)) ?? [];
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
        <p className="text-[13px] font-medium text-ink-soft">{formatDayLong(day)}</p>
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
          buddy={buddy}
          cheer={cheer}
          wave={greet}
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
              <div className="flex gap-3">
                <dt className="w-20 shrink-0 text-ink-faint">{t.today.monthGoal}</dt>
                <dd className={`min-w-0 truncate ${goals.month.status === "done" ? "text-ink-faint line-through" : ""}`}>{goals.month.title}</dd>
              </div>
            )}
            {goals.week.length > 0 && (
              <div className="flex gap-3">
                <dt className="w-20 shrink-0 text-ink-faint">{t.today.weekGoal}</dt>
                <dd className="min-w-0 truncate">{(activeWeek.length > 0 ? activeWeek : goals.week).map((g) => g.title).join(" · ")}</dd>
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
        <div className="space-y-6">
          {open.length > 0 && <TaskList tasks={open} tz={tz} now={now} onToggle={toggle} onEdit={setEditing} />}
          {done.length > 0 && (
            <div>
              <h2 className="mb-2.5 px-1 text-[13px] font-medium text-ink-faint">{t.today.doneSection}</h2>
              <TaskList tasks={done} tz={tz} now={now} onToggle={toggle} onEdit={setEditing} />
            </div>
          )}
        </div>
      )}

      <div className="space-y-2 pt-2 text-center">
        <ButtonLink href="/plan" variant="secondary" className="w-full">
          {t.today.planMyDay}
        </ButtonLink>
        <p className="text-[12px] text-ink-faint">{t.today.planHint}</p>
      </div>

      {editing && (
        <TaskSheet task={editing} tz={tz} weekGoals={activeWeek} onClose={() => setEditing(null)} onChanged={load} />
      )}

      {focus && (
        <Sheet open onClose={closeFocus} title={focus === "missing" ? t.common.error : formatTime(focus.scheduled_at, tz)}>
          {focus === "missing" ? (
            <p className="pb-4 text-ink-soft">{t.today.taskNotFound}</p>
          ) : (
            <div className="space-y-5">
              <p className="font-display text-[34px] leading-[1.05]">{focus.title}</p>
              {focus.status === "done" ? (
                <p className="text-ink-soft">{t.today.allDone}</p>
              ) : (
                <>
                  <Button size="lg" className="h-20 w-full text-[20px]" onClick={() => focusAction("done")}>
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
      {levelUp && <LevelUpOverlay event={levelUp} onClose={() => setLevelUp(null)} />}
    </div>
  );
}

/** Der Buddy mit einem kurzen Satz, wie es um den Tag steht. */
function StatusCard({
  status,
  buddy,
  cheer,
  wave,
  tz,
  onDone,
}: {
  status: DayStatus;
  buddy: BuddyStats | null;
  cheer: number;
  wave: boolean;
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
  const levels = buddy?.levels ?? { strength: 0, faith: 0, mind: 0 };

  return (
    <section aria-live="polite" className="flex items-center gap-3 rounded-3xl border border-line bg-card py-3 pl-2 pr-4">
      <Link href="/review" aria-label={t.status.openBuddy} className="shrink-0 rounded-2xl text-primary">
        <BuddyAvatar compact levels={levels} cheer={cheer} wave={wave} className="h-[76px] w-[69px]" />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="font-display text-[22px] leading-tight">{title}</p>
        <p className="mt-0.5 text-[13px] text-ink-soft [overflow-wrap:anywhere]">{line}</p>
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
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const isPast = !tomorrow && title.trim() !== "" && time < timeValue(new Date(), tz);

  // Tippt man ins Feld (oder steht schon Text drin), bekommt der Text die volle Breite und
  // Uhrzeit + "+" rutschen in eine zweite Zeile – so sieht man auch lange Aufgaben ganz.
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
      await addTasks([{ key: "quick", title: v.title, time: v.time, goal_id: null }], v.tomorrow ? shiftDateKey(day, 1) : day, tz);
      setTitle("");
      setTime(nextQuarterHour(tz));
      setTomorrow(false);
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

  const expanded = focused || title !== "" || tomorrow || speech.listening;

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
      <div className={expanded ? "" : "flex gap-2"}>
        <div className="relative min-w-0 flex-1">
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
            className={`${inputBase} w-full bg-canvas pl-4 pr-11`}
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
        {!expanded && timeAndAdd}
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
      {isPast && <p className="mt-2 px-1 text-[12px] text-warn-ink">{t.plan.pastTime}</p>}
      {hint && (
        <p className="mt-2 px-1 text-[12px] leading-relaxed text-ink-soft" aria-live="polite">
          {hint}
        </p>
      )}
    </form>
  );
}

function TaskList({
  tasks,
  tz,
  now,
  onToggle,
  onEdit,
}: {
  tasks: Task[];
  tz: string;
  now: number;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
}) {
  return (
    <ul className="divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-card">
      {tasks.map((task) => {
        const isDone = task.status === "done";
        // Offen und Uhrzeit schon vorbei → Uhrzeit in Coral, damit man es sofort sieht.
        const isLate = !isDone && new Date(task.scheduled_at).getTime() <= now;
        const timeColor = isDone ? "text-ink-faint" : isLate ? "font-semibold text-accent-ink" : "font-medium text-ink";
        return (
          <li key={task.id} className="flex items-start gap-4 px-5 py-4">
            <Checkbox checked={isDone} onChange={() => onToggle(task)} label={isDone ? t.today.markOpen : t.today.markDone} />
            <button className="flex min-w-0 flex-1 items-baseline gap-4 text-left" onClick={() => onEdit(task)}>
              <span className={`w-14 shrink-0 text-[13px] tabular-nums ${timeColor}`}>
                {formatTime(task.scheduled_at, tz)}
              </span>
              <span className={`min-w-0 text-[15px] [overflow-wrap:anywhere] ${isDone ? "text-ink-faint line-through" : ""}`}>{task.title}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
