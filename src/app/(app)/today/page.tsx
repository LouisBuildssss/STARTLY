"use client";
// Hauptbildschirm "Today": heutige Aufgaben nach Uhrzeit, abhaken, bearbeiten.
// Kommt man über eine Mitteilung (…/today?task=123), erscheint die Aufgabe
// groß mit einem "Done ✓"-Knopf.

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "@/components/AppShell";
import { TaskSheet } from "@/components/TaskSheet";
import { Button, ButtonLink, Checkbox, ErrorText, Sheet, Spinner, Toast } from "@/components/ui";
import { fetchCurrentGoals, fetchTask, fetchTasksForDay, updateTask, type CurrentGoals } from "@/lib/data";
import { setBadge } from "@/lib/platform";
import { formatDayLong, formatTime, todayKey } from "@/lib/time";
import type { Task } from "@/lib/types";
import { usePageData } from "@/lib/useOnForeground";
import { t } from "@/messages/en";

export default function TodayPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Today />
    </Suspense>
  );
}

function Today() {
  const { profile } = useSession();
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

  const load = useCallback(async () => {
    const key = todayKey(tz);
    setDay(key);
    try {
      const [list, current] = await Promise.all([fetchTasksForDay(key, tz), fetchCurrentGoals(tz)]);
      setTasks(list);
      setGoals(current);
      setError(null);
      setBadge(list.filter((x) => x.status === "open").length);
    } catch {
      setError(t.common.offline);
    }
  }, [tz]);

  usePageData(load);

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

  const open = tasks?.filter((x) => x.status === "open") ?? [];
  const done = tasks?.filter((x) => x.status === "done") ?? [];
  const activeWeek = goals.week.filter((g) => g.status === "active");

  return (
    <div className="space-y-5">
      <header>
        <p className="text-sm font-medium text-zinc-500">{formatDayLong(day)}</p>
        <h1 className="text-3xl font-bold tracking-tight">{t.nav.today}</h1>
      </header>

      <Link href="/goals" className="block rounded-2xl bg-indigo-50 p-4 text-sm dark:bg-indigo-950/60">
        {goals.week.length === 0 && !goals.month ? (
          <span className="font-medium text-indigo-700 dark:text-indigo-300">{t.today.noGoals} →</span>
        ) : (
          <div className="space-y-1">
            {goals.month && (
              <p>
                <span className="font-semibold text-indigo-700 dark:text-indigo-300">{t.today.monthGoal}: </span>
                <span className={goals.month.status === "done" ? "line-through opacity-60" : ""}>{goals.month.title}</span>
              </p>
            )}
            {goals.week.length > 0 && (
              <p>
                <span className="font-semibold text-indigo-700 dark:text-indigo-300">{t.today.weekGoal}: </span>
                {(activeWeek.length > 0 ? activeWeek : goals.week).map((g) => g.title).join(" · ")}
              </p>
            )}
          </div>
        )}
      </Link>

      <ButtonLink href="/plan" size="lg" className="w-full">
        {t.today.planMyDay}
      </ButtonLink>

      <ErrorText>{error}</ErrorText>

      {tasks === null ? (
        <Spinner />
      ) : tasks.length === 0 ? (
        <p className="py-10 text-center text-zinc-500">{t.today.empty}</p>
      ) : (
        <div className="space-y-5">
          {open.length === 0 ? (
            <p className="py-4 text-center font-medium text-emerald-600">{t.today.allDone}</p>
          ) : (
            <TaskList tasks={open} tz={tz} onToggle={toggle} onEdit={setEditing} />
          )}
          {done.length > 0 && (
            <div>
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-zinc-500">{t.today.doneSection}</h2>
              <TaskList tasks={done} tz={tz} onToggle={toggle} onEdit={setEditing} />
            </div>
          )}
        </div>
      )}

      {editing && (
        <TaskSheet task={editing} tz={tz} weekGoals={activeWeek} onClose={() => setEditing(null)} onChanged={load} />
      )}

      {focus && (
        <Sheet open onClose={closeFocus} title={focus === "missing" ? t.common.error : formatTime(focus.scheduled_at, tz)}>
          {focus === "missing" ? (
            <p className="pb-4">{t.today.taskNotFound}</p>
          ) : (
            <div className="space-y-4">
              <p className="text-2xl font-bold">{focus.title}</p>
              {focus.status === "done" ? (
                <p className="font-medium text-emerald-600">{t.today.allDone}</p>
              ) : (
                <>
                  <Button size="lg" className="h-20 w-full bg-emerald-600 text-2xl hover:bg-emerald-500" onClick={() => focusAction("done")}>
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

function TaskList({
  tasks,
  tz,
  onToggle,
  onEdit,
}: {
  tasks: Task[];
  tz: string;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
}) {
  return (
    <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
      {tasks.map((task) => {
        const isDone = task.status === "done";
        return (
          <li key={task.id} className="flex items-center gap-3 px-4 py-3">
            <Checkbox checked={isDone} onChange={() => onToggle(task)} label={isDone ? t.today.markOpen : t.today.markDone} />
            <button className="flex min-w-0 flex-1 items-baseline gap-3 text-left" onClick={() => onEdit(task)}>
              <span className={`w-16 shrink-0 text-sm tabular-nums ${isDone ? "text-zinc-400" : "font-semibold text-indigo-600 dark:text-indigo-400"}`}>
                {formatTime(task.scheduled_at, tz)}
              </span>
              <span className={`truncate ${isDone ? "text-zinc-400 line-through" : ""}`}>{task.title}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
