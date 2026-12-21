"use client";
// Das Eingabefeld für neue Aufgaben: auf Today und im Fenster "New task" (aus einem Gedanken).

import { useRef, useState, type FormEvent } from "react";
import { DayStrip } from "@/components/DayStrip";
import { GoalPicker } from "@/components/GoalChain";
import { Unfold } from "@/components/motion";
import { TargetPicker } from "@/components/TargetPicker";
import { AutoTextarea, Button, Icon, icons, inputBase, keepFocus, taskInputBase } from "@/components/ui";
import { addTasks, deleteTask } from "@/lib/data";
import { addHabit, deleteHabit, isOver } from "@/lib/habits";
import { parseSpokenTask } from "@/lib/spokenTask";
import { formatDayLong, hourAfter, nextQuarterHour, nowIn } from "@/lib/time";
import type { Goal, Target } from "@/lib/types";
import { speechLang, useSpeech } from "@/lib/useSpeech";
import { t } from "@/messages/en";

/**
 * Schnell eine Aufgabe hinzufügen: Titel + Tag + Uhrzeit + "+". Mit "Every day" wird es eine Gewohnheit.
 * Mit dem Mikrofon kann man sie auch einsprechen ("Mathe am Montag um 16 Uhr") – Uhrzeit, Tag und
 * "jeden Tag" werden erkannt und in die Felder übernommen, gespeichert wird erst mit "+".
 * Dasselbe passiert, wenn man so einen Satz tippt oder mit der Tastatur diktiert.
 *
 * start = schon ausgefüllt (aus einem Gedanken), dann ist gleich alles aufgeklappt.
 * submitLabel = großer Knopf mit Text statt "+".
 * onAdded bekommt einen kurzen Hinweis und eine Funktion, die das Hinzufügen zurücknimmt.
 */
export function QuickAdd({
  tz,
  today,
  day,
  onDay,
  canAddHabit,
  goalOptions,
  start,
  submitLabel,
  onAdded,
  onError,
}: {
  tz: string;
  today: string;
  day: string;
  onDay: (day: string) => void;
  canAddHabit: boolean;
  goalOptions: Goal[];
  start?: { title: string; time: string | null; daily: boolean };
  submitLabel?: string;
  onAdded: (note: string | undefined, undo: () => Promise<void>) => Promise<void>;
  onError: () => void;
}) {
  const [title, setTitle] = useState(start?.title ?? "");
  // Selbst gewählte Uhrzeit, oder (mit "day") der Vorschlag nach der letzten Aufgabe an genau diesem Tag.
  const [picked, setPicked] = useState<{ time: string; day?: string } | null>(start?.time ? { time: start.time } : null);
  const pickedTime = picked && (!picked.day || picked.day === day) ? picked.time : null;
  // Sonst: heute die nächste Viertelstunde, an anderen Tagen 8 Uhr
  const time = pickedTime ?? (day === today ? nextQuarterHour(tz) : "08:00");
  const [daily, setDaily] = useState(start?.daily ?? false);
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
      let undo: () => Promise<void>;
      if (v.daily) {
        const habit = await addHabit({ title: v.title, time: v.time, target, day: v.day }, tz);
        note = habit.from === today ? t.habits.added : t.habits.addedFrom(formatDayLong(habit.from));
        undo = () => deleteHabit(habit, tz);
      } else {
        const ids = await addTasks([{ key: "quick", title: v.title, time: v.time, goal_id: goalId || null, target }], v.day, tz);
        if (v.day !== today) note = t.today.addedFor(formatDayLong(v.day));
        undo = async () => void (await Promise.all(ids.map(deleteTask)));
      }
      setTitle("");
      // Der Tag bleibt gewählt: So sieht man die Aufgabe und kann gleich die nächste eintragen.
      setPicked(v.day === today ? null : { time: hourAfter(v.time), day: v.day });
      setDaily(false);
      setTarget(null);
      setGoalPick("");
      await onAdded(note, undo);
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

  const expanded = !!start || focused || title !== "" || day !== today || daily || target !== null || goalId !== "" || speech.listening;

  const timeAndAdd = (
    <>
      <input
        type="time"
        value={time}
        onChange={(e) => setPicked({ time: e.target.value })}
        aria-label={t.today.timeLabel}
        className={`${inputBase} h-11 w-[96px] shrink-0 tabular-nums`}
      />
      {!submitLabel && (
        <Button
          type="submit"
          variant={title.trim() ? "primary" : "secondary"}
          disabled={busy || !title.trim()}
          aria-label={t.today.quickAdd}
          size="icon"
        >
          <Icon d="M12 5v14M5 12h14" />
        </Button>
      )}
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
      {submitLabel && (
        <Button type="submit" size="lg" className="mt-6 w-full" disabled={busy || !title.trim()}>
          {submitLabel}
        </Button>
      )}
    </form>
  );
}
