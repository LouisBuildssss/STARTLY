"use client";
// Fenster zum Bearbeiten einer Aufgabe: Titel, Uhrzeit, Timer/Zähler, Ziel, erledigt, löschen.

import { useState } from "react";
import { TargetPicker } from "@/components/TargetPicker";
import { AutoTextarea, Button, ErrorText, Field, SelectField, Sheet, taskInputBase } from "@/components/ui";
import { deleteTask, updateTask } from "@/lib/data";
import { setTarget as saveTarget } from "@/lib/docs";
import { dateKey, timeValue, toUtcIso } from "@/lib/time";
import type { Goal, Target, Task } from "@/lib/types";
import { t } from "@/messages/en";

export function TaskSheet({
  task,
  target: oldTarget,
  tz,
  weekGoals,
  onClose,
  onChanged,
}: {
  task: Task;
  target: Target | null;
  tz: string;
  weekGoals: Goal[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [time, setTime] = useState(timeValue(task.scheduled_at, tz));
  const [target, setTarget] = useState(oldTarget);
  const [goalId, setGoalId] = useState(task.goal_id ?? "");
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
        scheduled_at: toUtcIso(dateKey(task.scheduled_at, tz), time, tz),
        goal_id: goalId || null,
      });
      if (target?.type !== oldTarget?.type || target?.amount !== oldTarget?.amount) await saveTarget(task.id, target);
    });

  const toggleDone = () => run(() => updateTask(task.id, { status: task.status === "done" ? "open" : "done" }));

  const remove = () => {
    if (!window.confirm(t.today.deleteConfirm)) return;
    run(() => deleteTask(task.id));
  };

  return (
    <Sheet open onClose={onClose} title={t.today.editTitle}>
      <div className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">{t.today.titleLabel}</span>
          <AutoTextarea
            value={title}
            onValue={setTitle}
            onEnter={() => (document.activeElement as HTMLElement | null)?.blur()}
            enterKeyHint="done"
            maxLength={200}
            className={`${taskInputBase} w-full bg-card px-4`}
          />
        </label>
        <Field label={t.today.timeLabel} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">{t.target.label}</span>
          <TargetPicker value={target} onChange={setTarget} />
        </div>
        {weekGoals.length > 0 && (
          <SelectField
            label={t.today.goalLabel}
            value={goalId}
            onChange={setGoalId}
            options={[{ value: "", label: t.today.noGoal }, ...weekGoals.map((g) => ({ value: g.id, label: g.title }))]}
          />
        )}
        <ErrorText>{error}</ErrorText>
        <Button className="w-full" size="lg" disabled={busy || !time} onClick={save}>
          {t.common.save}
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" disabled={busy} onClick={toggleDone}>
            {task.status === "done" ? t.today.markOpen : t.today.markDone}
          </Button>
          <Button variant="ghost" className="text-danger hover:text-danger" disabled={busy} onClick={remove}>
            {t.common.delete}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
