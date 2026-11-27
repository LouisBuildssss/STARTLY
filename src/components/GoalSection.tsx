"use client";
// Ein Bereich mit Zielen (Woche, Monat oder Jahr): anzeigen, hinzufügen,
// abhaken, bearbeiten, mit einem übergeordneten Ziel verknüpfen.

import { useState, type FormEvent } from "react";
import { Button, Checkbox, ErrorText, Field, Sheet } from "@/components/ui";
import { addGoal, deleteGoal, updateGoal } from "@/lib/data";
import type { Goal, GoalLevel } from "@/lib/types";
import { t } from "@/messages/en";

const MAX: Record<GoalLevel, number> = { week: 5, month: 1, year: 1 };

export function GoalSection({
  level,
  title,
  hint,
  goals,
  periodStart,
  parentOptions,
  onChanged,
  badge,
}: {
  level: GoalLevel;
  title: string;
  hint: string;
  goals: Goal[];
  periodStart: string;
  parentOptions: Goal[]; // mögliche übergeordnete Ziele (Woche → Monat, Monat → Jahr)
  onChanged: () => void;
  badge?: string;
}) {
  const [newTitle, setNewTitle] = useState("");
  const [editing, setEditing] = useState<Goal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canAdd = goals.length < MAX[level];
  const done = goals.filter((g) => g.status === "done").length;

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await addGoal({
        level,
        title: newTitle,
        period_start: periodStart,
        parent_goal_id: parentOptions.length === 1 ? parentOptions[0].id : null,
      });
      setNewTitle("");
      onChanged();
    } catch {
      setError(t.common.error);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(goal: Goal) {
    try {
      await updateGoal(goal.id, { status: goal.status === "done" ? "active" : "done" });
      onChanged();
    } catch {
      setError(t.common.error);
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">
          {title} {badge ? <span className="text-sm font-normal text-zinc-400">({badge})</span> : null}
        </h2>
        {level === "week" && goals.length > 0 && (
          <span className="text-sm font-medium text-indigo-600 dark:text-indigo-400">{t.goals.progress(done, goals.length)}</span>
        )}
      </div>
      <p className="mb-3 text-sm text-zinc-500">{hint}</p>

      {level === "week" && goals.length > 0 && (
        <div className="mb-3 h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
          <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${(done / goals.length) * 100}%` }} />
        </div>
      )}

      {goals.length > 0 && (
        <ul className="mb-3 space-y-2">
          {goals.map((goal) => {
            const parent = parentOptions.find((p) => p.id === goal.parent_goal_id);
            return (
              <li key={goal.id} className="flex items-center gap-3">
                <Checkbox
                  checked={goal.status === "done"}
                  onChange={() => toggle(goal)}
                  label={goal.status === "done" ? t.goals.markActive : t.goals.markDone}
                />
                <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(goal)}>
                  <span className={`block ${goal.status === "done" ? "text-zinc-400 line-through" : "font-medium"}`}>{goal.title}</span>
                  {parent && <span className="block truncate text-xs text-zinc-500">↳ {t.goals.partOf}: {parent.title}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {canAdd ? (
        <form onSubmit={add} className="flex gap-2">
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder={t.goals.addPlaceholder}
            maxLength={200}
            aria-label={t.goals.add}
            className="h-11 min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
          />
          <Button type="submit" disabled={busy || !newTitle.trim()}>
            +
          </Button>
        </form>
      ) : level === "week" ? (
        <p className="text-xs text-zinc-500">{t.goals.maxWeek}</p>
      ) : null}

      <ErrorText>{error}</ErrorText>

      {editing && (
        <GoalSheet goal={editing} parentOptions={parentOptions} onClose={() => setEditing(null)} onChanged={onChanged} />
      )}
    </section>
  );
}

function GoalSheet({
  goal,
  parentOptions,
  onClose,
  onChanged,
}: {
  goal: Goal;
  parentOptions: Goal[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [title, setTitle] = useState(goal.title);
  const [parentId, setParentId] = useState(goal.parent_goal_id ?? "");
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

  return (
    <Sheet open onClose={onClose} title={t.common.edit}>
      <div className="space-y-4">
        <Field label={t.today.goalLabel} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        {parentOptions.length > 0 && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">{t.goals.linkTo}</span>
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="h-12 w-full rounded-xl border border-zinc-300 bg-white px-3 dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="">{t.goals.noParent}</option>
              {parentOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <ErrorText>{error}</ErrorText>
        <Button
          className="w-full"
          disabled={busy || !title.trim()}
          onClick={() => run(() => updateGoal(goal.id, { title: title.trim().slice(0, 200), parent_goal_id: parentId || null }))}
        >
          {t.common.save}
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => run(() => updateGoal(goal.id, { status: "dropped" }))}>
            {t.goals.drop}
          </Button>
          <Button
            variant="secondary"
            className="text-red-600 dark:text-red-400"
            disabled={busy}
            onClick={() => window.confirm(t.goals.deleteConfirm) && run(() => deleteGoal(goal.id))}
          >
            {t.common.delete}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
