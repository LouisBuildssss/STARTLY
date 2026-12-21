// Lesen und Speichern von Aufgaben und Zielen (läuft im Browser).
// Dank RLS bekommt man dabei automatisch nur die eigenen Daten.
import { createClient } from "@/lib/supabase/client";
import { addTargets, removeTarget } from "@/lib/docs";
import { loadGoalTree } from "@/lib/goalChain";
import { dateKey, dayRangeUtc, periodStart, shiftDateKey, toUtcIso } from "@/lib/time";
import type { DraftTask, Goal, GoalLevel, Task } from "@/lib/types";

const db = () => createClient();

// ---------- Aufgaben ----------

export async function fetchTasksForDay(key: string, tz: string, includeDropped = false): Promise<Task[]> {
  const { from, to } = dayRangeUtc(key, tz);
  let q = db().from("tasks").select("*").gte("scheduled_at", from).lt("scheduled_at", to).order("scheduled_at");
  if (!includeDropped) q = q.neq("status", "dropped");
  const { data, error } = await q;
  if (error) throw error;
  return data as Task[];
}

export async function fetchTasksBetween(fromKey: string, toKeyExclusive: string, tz: string): Promise<Task[]> {
  const from = dayRangeUtc(fromKey, tz).from;
  const to = dayRangeUtc(toKeyExclusive, tz).from;
  const { data, error } = await db()
    .from("tasks")
    .select("id, title, scheduled_at, status, goal_id")
    .gte("scheduled_at", from)
    .lt("scheduled_at", to)
    .order("scheduled_at");
  if (error) throw error;
  return data as Task[];
}

export async function fetchTask(id: string): Promise<Task | null> {
  const { data, error } = await db().from("tasks").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as Task) ?? null;
}

/** Gibt die ids der neuen Aufgaben zurück. */
export async function addTasks(drafts: DraftTask[], key: string, tz: string): Promise<string[]> {
  // Die id wird hier vergeben, damit das Ziel (Dauer/Anzahl) gleich zur richtigen Aufgabe gehört.
  const items = drafts.filter((d) => d.title.trim()).map((d) => ({ ...d, id: crypto.randomUUID() }));
  if (items.length === 0) return [];
  const { error } = await db()
    .from("tasks")
    .insert(
      items.map((d) => ({ id: d.id, title: d.title.trim().slice(0, 200), scheduled_at: toUtcIso(key, d.time, tz), goal_id: d.goal_id })),
    );
  if (error) throw error;
  await addTargets(items.flatMap((d) => (d.target ? [{ taskId: d.id, target: d.target }] : [])));
  return items.map((d) => d.id);
}

export async function updateTask(
  id: string,
  patch: Partial<Pick<Task, "title" | "scheduled_at" | "goal_id" | "status" | "snoozed_until">>,
) {
  const { error } = await db().from("tasks").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deleteTask(id: string) {
  const { error } = await db().from("tasks").delete().eq("id", id);
  if (error) throw error;
  await removeTarget(id); // gemessene Fokus-Zeiten bleiben für die Statistik
}

/** Aufgabe auf morgen verschieben – gleiche Uhrzeit. */
export async function moveTaskToNextDay(task: Task) {
  const next = new Date(new Date(task.scheduled_at).getTime() + 24 * 60 * 60 * 1000).toISOString();
  await updateTask(task.id, { scheduled_at: next, status: "open" });
}

// ---------- Ziele ----------

export type CurrentGoals = { week: Goal[]; month: Goal | null; year: Goal | null };

export async function fetchGoalsForPeriod(level: GoalLevel, start: string): Promise<Goal[]> {
  const { data, error } = await db()
    .from("goals")
    .select("*")
    .eq("level", level)
    .eq("period_start", start)
    .neq("status", "dropped")
    .order("created_at");
  if (error) throw error;
  return data as Goal[];
}

export async function fetchCurrentGoals(tz: string): Promise<CurrentGoals> {
  const [week, month, year] = await Promise.all([
    fetchGoalsForPeriod("week", periodStart("week", tz)),
    fetchGoalsForPeriod("month", periodStart("month", tz)),
    fetchGoalsForPeriod("year", periodStart("year", tz)),
  ]);
  return { week, month: month[0] ?? null, year: year[0] ?? null };
}

/** Ziele mit diesen IDs und alle darüber (für die Ziel-Kette unter den Aufgaben). */
export function fetchGoalTree(ids: Iterable<string | null | undefined>, known: Iterable<Goal | null | undefined> = []) {
  return loadGoalTree(db(), ids, known);
}

export async function addGoal(goal: { level: GoalLevel; title: string; period_start: string; parent_goal_id?: string | null }) {
  const { data, error } = await db()
    .from("goals")
    .insert({ ...goal, title: goal.title.trim().slice(0, 200) })
    .select("*")
    .single();
  if (error) throw error;
  return data as Goal;
}

export async function updateGoal(id: string, patch: Partial<Pick<Goal, "title" | "status" | "parent_goal_id">>) {
  const { error } = await db().from("goals").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deleteGoal(id: string) {
  const { error } = await db().from("goals").delete().eq("id", id);
  if (error) throw error;
}

// ---------- Statistik ----------

export type DayStat = { key: string; planned: number; done: number };

/** Erledigt/geplant pro Tag für eine Liste von Tagen. Verworfene zählen als "nicht geschafft". */
export async function fetchDayStats(keys: string[], tz: string): Promise<DayStat[]> {
  if (keys.length === 0) return [];
  const tasks = await fetchTasksBetween(keys[0], shiftDateKey(keys[keys.length - 1], 1), tz);
  const map = new Map(keys.map((k) => [k, { key: k, planned: 0, done: 0 }]));
  for (const task of tasks) {
    const stat = map.get(dateKey(task.scheduled_at, tz));
    if (!stat) continue;
    stat.planned++;
    if (task.status === "done") stat.done++;
  }
  return keys.map((k) => map.get(k)!);
}

/** Ab wie viel Prozent erledigter Aufgaben ein Tag für die Serie zählt. */
export const STREAK_THRESHOLD = 0.5;

export function dayCounts(stat: DayStat): boolean {
  return stat.planned > 0 && stat.done / stat.planned >= STREAK_THRESHOLD;
}

/** Serie: Tage am Stück (bis gestern, plus heute falls schon geschafft). Liste: ältester zuerst, heute zuletzt. */
export function computeStreak(stats: DayStat[]): number {
  let streak = 0;
  const today = stats[stats.length - 1];
  for (let i = stats.length - 2; i >= 0; i--) {
    if (dayCounts(stats[i])) streak++;
    else break;
  }
  if (today && dayCounts(today)) streak++;
  return streak;
}
