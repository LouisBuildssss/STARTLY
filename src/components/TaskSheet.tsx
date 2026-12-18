"use client";
// Fenster zum Bearbeiten einer Aufgabe: Titel, Tag, Uhrzeit, Timer/Zähler, Ziel, erledigt, löschen.
// Gehört sie zu einer Gewohnheit, gilt alles hier nur für heute (kein anderer Tag, "Skip today" statt Löschen).

import { useState } from "react";
import Link from "next/link";
import { DayStrip } from "@/components/DayStrip";
import { GoalLine, goalOptionLabel } from "@/components/GoalChain";
import { TargetPicker } from "@/components/TargetPicker";
import { AutoTextarea, Button, ErrorText, Field, SelectField, Sheet, taskInputBase } from "@/components/ui";
import { deleteTask, updateTask } from "@/lib/data";
import { setTarget as saveTarget } from "@/lib/docs";
import { goalChain, type GoalMap } from "@/lib/goalChain";
import { isHabitTask } from "@/lib/habit";
import { dateKey, timeValue, toUtcIso, todayKey } from "@/lib/time";
import type { Goal, Target, Task } from "@/lib/types";
import { t } from "@/messages/en";

export function TaskSheet({
  task,
  target: oldTarget,
  tz,
  goalOptions,
  goals,
  onClose,
  onChanged,
}: {
  task: Task;
  target: Target | null;
  tz: string;
  goalOptions: Goal[]; // Ziele, die man wählen kann (diese Woche, dieser Monat, dieses Jahr)
  goals: GoalMap; // alle geladenen Ziele – für die Kette und ein älteres Ziel der Aufgabe
  onClose: () => void;
  onChanged: () => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [time, setTime] = useState(timeValue(task.scheduled_at, tz));
  const [day, setDay] = useState(dateKey(task.scheduled_at, tz));
  const today = todayKey(tz);
  const isHabit = isHabitTask(task.id);
  const [target, setTarget] = useState(oldTarget);
  const [goalId, setGoalId] = useState(task.goal_id ?? "");
  // Hängt die Aufgabe noch an einem Ziel von früher (z. B. letzte Woche), bleibt es wählbar.
  const old = task.goal_id ? goals.get(task.goal_id) : undefined;
  const choices = old && !goalOptions.some((g) => g.id === old.id) ? [old, ...goalOptions] : goalOptions;
  const above = goalChain(goalId, goals).slice(1); // worauf das gewählte Ziel einzahlt
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged();
      onClose();
    } catch {
      setError(t.common.error);
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(async () => {
      await updateTask(task.id, {
        title: title.trim().slice(0, 200) || task.title,
        scheduled_at: toUtcIso(day, time, tz),
        goal_id: goalId || null,
      });
      if (target?.type !== oldTarget?.type || target?.amount !== oldTarget?.amount) await saveTarget(task.id, target);
    });

  const toggleDone = () => run(() => updateTask(task.id, { status: task.status === "done" ? "open" : "done" }));

  const remove = () => {
    if (!window.confirm(t.today.deleteConfirm)) return;
    run(() => deleteTask(task.id));
  };

  // Nicht löschen: Sonst würde die Gewohnheit die Aufgabe für heute gleich wieder anlegen.
  const skip = () => run(() => updateTask(task.id, { status: "dropped" }));

  return (
    <Sheet open onClose={onClose} title={t.today.editTitle}>
      <div className="space-y-6">
        {isHabit && (
          <p className="text-[15px] leading-relaxed text-ink-soft">
            {t.habits.onlyToday}{" "}
            <Link href="/goals" className="text-ink underline underline-offset-4">
              {t.habits.editAll}
            </Link>
          </p>
        )}
        <label className="block">
          <span className="block text-[15px] text-ink-soft">{t.today.titleLabel}</span>
          <AutoTextarea
            value={title}
            onValue={setTitle}
            onEnter={() => (document.activeElement as HTMLElement | null)?.blur()}
            enterKeyHint="done"
            maxLength={200}
            className={`${taskInputBase} w-full`}
          />
        </label>
        {!isHabit && day >= today && (
          <div>
            <span className="mb-2 block text-[15px] text-ink-soft">{t.today.dayLabel}</span>
            <DayStrip today={today} value={day} onChange={setDay} />
          </div>
        )}
        <Field label={t.today.timeLabel} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        <div>
          <span className="mb-2 block text-[15px] text-ink-soft">{t.target.label}</span>
          <TargetPicker value={target} onChange={setTarget} />
        </div>
        {choices.length > 0 && (
          <div>
            <SelectField
              label={t.chain.label}
              value={goalId}
              onChange={setGoalId}
              options={[{ value: "", label: t.today.noGoal }, ...choices.map((g) => ({ value: g.id, label: goalOptionLabel(g) }))]}
            />
            {above.length > 0 && <GoalLine chain={above} lead={t.chain.countsTowards} className="mt-2" />}
          </div>
        )}
        <ErrorText>{error}</ErrorText>
        <Button className="w-full" size="lg" disabled={busy || !time} onClick={save}>
          {t.common.save}
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" disabled={busy} onClick={toggleDone}>
            {task.status === "done" ? t.today.markOpen : t.today.markDone}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={isHabit ? skip : remove}>
            {isHabit ? t.habits.skip : t.common.delete}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
