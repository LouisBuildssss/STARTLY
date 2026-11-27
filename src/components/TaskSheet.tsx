"use client";
// Fenster zum Bearbeiten einer Aufgabe: Titel, Uhrzeit, Ziel, erledigt, löschen.

import { useState } from "react";
import { Button, ErrorText, Field, Sheet } from "@/components/ui";
import { deleteTask, updateTask } from "@/lib/data";
import { dateKey, timeValue, toUtcIso } from "@/lib/time";
import type { Goal, Task } from "@/lib/types";
import { t } from "@/messages/en";

export function TaskSheet({
  task,
  tz,
  weekGoals,
  onClose,
  onChanged,
}: {
  task: Task;
  tz: string;
  weekGoals: Goal[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [time, setTime] = useState(timeValue(task.scheduled_at, tz));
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
    run(() =>
      updateTask(task.id, {
        title: title.trim().slice(0, 200) || task.title,
        scheduled_at: toUtcIso(dateKey(task.scheduled_at, tz), time, tz),
        goal_id: goalId || null,
      }),
    );

  const toggleDone = () => run(() => updateTask(task.id, { status: task.status === "done" ? "open" : "done" }));

  const remove = () => {
    if (!window.confirm(t.today.deleteConfirm)) return;
    run(() => deleteTask(task.id));
  };

  return (
    <Sheet open onClose={onClose} title={t.today.editTitle}>
      <div className="space-y-4">
        <Field label={t.today.titleLabel} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        <Field label={t.today.timeLabel} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        {weekGoals.length > 0 && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">{t.today.goalLabel}</span>
            <select
              value={goalId}
              onChange={(e) => setGoalId(e.target.value)}
              className="h-12 w-full rounded-xl border border-zinc-300 bg-white px-3 dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="">{t.today.noGoal}</option>
              {weekGoals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <ErrorText>{error}</ErrorText>
        <Button className="w-full" disabled={busy || !time} onClick={save}>
          {t.common.save}
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" disabled={busy} onClick={toggleDone}>
            {task.status === "done" ? t.today.markOpen : t.today.markDone}
          </Button>
          <Button variant="secondary" className="text-red-600 dark:text-red-400" disabled={busy} onClick={remove}>
            {t.common.delete}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
