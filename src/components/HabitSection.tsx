"use client";
// Gewohnheiten auf der Seite "Goals": einmal festlegen, jeden Tag erinnert. Man sieht, wie viele Tage
// man sie schon am Stück geschafft hat, und kann sie hier auch für heute abhaken.

import { useRef, useState, type FormEvent } from "react";
import { TASKS_CHANGED } from "@/components/AlarmOverlay";
import { AnimatePresence, Unfold, m } from "@/components/motion";
import { TargetPicker } from "@/components/TargetPicker";
import { AutoTextarea, Button, Checkbox, ErrorText, Field, Icon, Section, Sheet, Strike, inputBase, taskInputBase } from "@/components/ui";
import { updateTask } from "@/lib/data";
import { MAX_HABITS, habitTaskId } from "@/lib/habit";
import { addHabit, deleteHabit, isOver, updateHabit } from "@/lib/habits";
import { formatDayLong, formatTime, toUtcIso, todayKey } from "@/lib/time";
import type { Habit, TaskStatus } from "@/lib/types";
import { t } from "@/messages/en";

/** status: die Aufgabe von heute (null = fängt erst später an). */
export type HabitView = { habit: Habit; status: TaskStatus | null; streak: number };

export function HabitSection({ habits, tz, onChanged }: { habits: HabitView[]; tz: string; onChanged: () => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("18:00");
  const [editing, setEditing] = useState<Habit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const today = todayKey(tz);
  const due = habits.filter((x) => x.status === "open" || x.status === "done");

  async function changed() {
    window.dispatchEvent(new Event(TASKS_CHANGED)); // Today und der Alarm laden ihre Aufgaben neu
    await onChanged();
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !time) return;
    setBusy(true);
    setError(null);
    try {
      await addHabit({ title, time, target: null, day: today }, tz);
      setTitle("");
      await changed();
    } catch {
      setError(t.common.error);
    } finally {
      setBusy(false);
    }
  }

  async function toggle({ habit, status }: HabitView) {
    try {
      await updateTask(habitTaskId(habit.id, today), { status: status === "done" ? "open" : "done" });
      await changed();
    } catch {
      setError(t.common.error);
    }
  }

  function line({ habit, status, streak }: HabitView): string {
    const at = formatTime(toUtcIso(today, habit.time, tz), tz);
    if (habit.from > today) return `${at} · ${t.habits.starts(formatDayLong(habit.from))}`;
    if (status === "dropped") return `${at} · ${t.habits.skipped}`;
    return streak > 0 ? `${at} · ${t.habits.streak(streak)}` : at;
  }

  return (
    <Section
      title={t.habits.title}
      right={
        due.length > 0 ? (
          <span className="text-[15px] tabular-nums text-ink-soft">
            {t.habits.progress(due.filter((x) => x.status === "done").length, due.length)}
          </span>
        ) : null
      }
    >
      <p className="-mt-3 mb-4 text-[15px] text-ink-faint">{t.habits.hint}</p>

      {habits.length > 0 && (
        <ul className="mb-4">
          <AnimatePresence initial={false}>
            {habits.map((view) => {
              const { habit, status, streak } = view;
              const done = status === "done";
              return (
                <m.li
                  key={habit.id}
                  layout="position"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 380, damping: 38 }}
                  className="overflow-hidden"
                >
                  <div className="flex items-start gap-4 py-3.5 pl-0.5">
                    {status === null ? (
                      <span className="h-6 w-6 shrink-0 border-[1.5px] border-line" aria-hidden="true" />
                    ) : (
                      <Checkbox checked={done} onChange={() => toggle(view)} label={done ? t.goals.markActive : t.goals.markDone} />
                    )}
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEditing(habit)}>
                      <span className="block font-display text-[21px] leading-[26px] [overflow-wrap:anywhere]">
                        <Strike on={done}>{habit.title}</Strike>
                      </span>
                      <span
                        className={`mt-0.5 block text-[15px] tabular-nums ${streak > 0 && status !== "dropped" ? "text-leaf" : "text-ink-soft"}`}
                      >
                        {line(view)}
                      </span>
                    </button>
                  </div>
                </m.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}

      {habits.length < MAX_HABITS ? (
        <form ref={formRef} onSubmit={add}>
          <div className="flex items-end gap-3">
            <AutoTextarea
              value={title}
              onValue={setTitle}
              onEnter={() => formRef.current?.requestSubmit()}
              enterKeyHint="done"
              placeholder={t.habits.placeholder}
              maxLength={200}
              aria-label={t.habits.add}
              className={`${taskInputBase} min-w-0 flex-1`}
            />
            <Button
              type="submit"
              variant={title.trim() ? "primary" : "secondary"}
              disabled={busy || !title.trim() || !time}
              aria-label={t.habits.add}
              size="icon"
            >
              <Icon d="M12 5v14M5 12h14" />
            </Button>
          </div>
          <Unfold open={title.trim() !== ""}>
            <label className="flex items-center justify-between gap-3 pb-0.5 pt-3 text-[15px]">
              {t.habits.remindAt}
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={`${inputBase} h-11 w-[96px] shrink-0 tabular-nums`}
              />
            </label>
            {time && isOver(time, tz) && <p className="mt-2 text-[15px] text-ink-soft">{t.habits.timeOver}</p>}
          </Unfold>
        </form>
      ) : (
        <p className="text-[15px] text-ink-faint">{t.habits.max}</p>
      )}

      <div className="mt-3">
        <ErrorText>{error}</ErrorText>
      </div>

      {editing && <HabitSheet habit={editing} tz={tz} onClose={() => setEditing(null)} onChanged={changed} />}
    </Section>
  );
}

function HabitSheet({ habit, tz, onClose, onChanged }: { habit: Habit; tz: string; onClose: () => void; onChanged: () => Promise<void> }) {
  const [title, setTitle] = useState(habit.title);
  const [time, setTime] = useState(habit.time);
  const [target, setTarget] = useState(habit.target);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      void onChanged();
      onClose();
    } catch {
      setError(t.common.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open onClose={onClose} title={t.habits.edit}>
      <div className="space-y-6">
        <label className="block">
          <span className="block text-[15px] text-ink-soft">{t.habits.titleLabel}</span>
          <AutoTextarea
            value={title}
            onValue={setTitle}
            onEnter={() => (document.activeElement as HTMLElement | null)?.blur()}
            enterKeyHint="done"
            maxLength={200}
            className={`${taskInputBase} w-full`}
          />
        </label>
        <Field label={t.habits.remindAt} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        <div>
          <span className="mb-2 block text-[15px] text-ink-soft">{t.target.label}</span>
          <TargetPicker value={target} onChange={setTarget} />
        </div>
        <ErrorText>{error}</ErrorText>
        <Button
          className="w-full"
          size="lg"
          disabled={busy || !title.trim() || !time}
          onClick={() => run(() => updateHabit({ ...habit, title: title.trim().slice(0, 200), time, target }, tz))}
        >
          {t.common.save}
        </Button>
        <Button
          variant="ghost"
          className="w-full"
          disabled={busy}
          onClick={() => window.confirm(t.habits.removeConfirm) && run(() => deleteHabit(habit, tz))}
        >
          {t.habits.remove}
        </Button>
      </div>
    </Sheet>
  );
}
