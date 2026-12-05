"use client";
// Ein Bereich mit Zielen (Woche, Monat oder Jahr): anzeigen, hinzufügen,
// abhaken, bearbeiten, mit einem übergeordneten Ziel verknüpfen.

import { useState, type FormEvent } from "react";
import { Button, Checkbox, ErrorText, Field, Icon, SelectField, Sheet, inputBase } from "@/components/ui";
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
    <section className="rounded-3xl border border-line bg-card p-5">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-[26px] leading-none">
          {title} {badge ? <span className="font-sans text-[13px] text-ink-faint">{badge}</span> : null}
        </h2>
        {level === "week" && goals.length > 0 && (
          <span className="text-[13px] font-medium tabular-nums text-ink-soft">{t.goals.progress(done, goals.length)}</span>
        )}
      </div>
      <p className="mb-4 text-[13px] text-ink-faint">{hint}</p>

      {level === "week" && goals.length > 0 && (
        <div className="mb-4 h-1 overflow-hidden rounded-full bg-subtle">
          <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${(done / goals.length) * 100}%` }} />
        </div>
      )}

      {goals.length > 0 && (
        <ul className="mb-4 divide-y divide-line-soft">
          {goals.map((goal) => {
            const parent = parentOptions.find((p) => p.id === goal.parent_goal_id);
            return (
              <li key={goal.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <Checkbox
                  checked={goal.status === "done"}
                  onChange={() => toggle(goal)}
                  label={goal.status === "done" ? t.goals.markActive : t.goals.markDone}
                />
                <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(goal)}>
                  <span className={`block text-[15px] ${goal.status === "done" ? "text-ink-faint line-through" : ""}`}>{goal.title}</span>
                  {parent && (
                    <span className="mt-0.5 block truncate text-[12px] text-ink-faint">
                      {t.goals.partOf} · {parent.title}
                    </span>
                  )}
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
            placeholder={t.goals.placeholder[level]}
            maxLength={200}
            aria-label={t.goals.add}
            className={`${inputBase} h-11 min-w-0 flex-1 bg-canvas px-4`}
          />
          <Button
            type="submit"
            variant={newTitle.trim() ? "primary" : "secondary"}
            disabled={busy || !newTitle.trim()}
            aria-label={t.goals.add}
            size="icon"
          >
            <Icon d="M12 5v14M5 12h14" />
          </Button>
        </form>
      ) : level === "week" ? (
        <p className="text-[12px] text-ink-faint">{t.goals.maxWeek}</p>
      ) : null}

      <div className="mt-3">
        <ErrorText>{error}</ErrorText>
      </div>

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
          <SelectField
            label={t.goals.linkTo}
            value={parentId}
            onChange={setParentId}
            options={[{ value: "", label: t.goals.noParent }, ...parentOptions.map((p) => ({ value: p.id, label: p.title }))]}
          />
        )}
        <ErrorText>{error}</ErrorText>
        <Button
          className="w-full"
          size="lg"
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
            variant="ghost"
            className="text-danger hover:text-danger"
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
