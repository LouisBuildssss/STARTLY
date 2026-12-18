// Ziel-Kette: Aufgabe → Wochenziel → Monatsziel → Jahresziel.
// Damit man bei jeder Aufgabe sieht, wofür man sie macht ("Post 3 reels → 500 followers").
// Die Verbindung steht schon in der Datenbank: tasks.goal_id und goals.parent_goal_id.
// Läuft in der App und auf dem Server (dort mit dem Admin-Zugang).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Goal } from "./types";

export type GoalMap = Map<string, Goal>;

/** Woche → Monat → Jahr: mehr als drei Stufen gibt es nicht. */
const DEPTH = 3;

/**
 * Holt die Ziele mit diesen IDs und alle, die darüber hängen.
 * "known" = schon geladene Ziele (z. B. die von dieser Woche) – die werden nicht noch mal abgefragt.
 */
export async function loadGoalTree(
  client: SupabaseClient,
  ids: Iterable<string | null | undefined>,
  known: Iterable<Goal | null | undefined> = [],
): Promise<GoalMap> {
  const map: GoalMap = new Map();
  for (const goal of known) if (goal) map.set(goal.id, goal);
  const missing = (list: Iterable<string | null | undefined>) => [...new Set([...list].filter((id): id is string => !!id && !map.has(id)))];

  let ask = missing([...ids, ...[...map.values()].map((g) => g.parent_goal_id)]);
  for (let round = 0; round < DEPTH && ask.length > 0; round++) {
    const { data, error } = await client.from("goals").select("*").in("id", ask);
    if (error) throw error;
    const found = (data ?? []) as Goal[];
    for (const goal of found) map.set(goal.id, goal);
    ask = missing(found.map((g) => g.parent_goal_id));
  }
  return map;
}

/** Die Kette ab dem Ziel einer Aufgabe nach oben. Gestrichene Ziele fallen raus, die darüber bleiben. */
export function goalChain(goalId: string | null | undefined, goals: GoalMap): Goal[] {
  const chain: Goal[] = [];
  const seen = new Set<string>();
  let id = goalId;
  while (id && !seen.has(id) && seen.size < DEPTH + 1) {
    seen.add(id);
    const goal = goals.get(id);
    if (!goal) break;
    if (goal.status !== "dropped") chain.push(goal);
    id = goal.parent_goal_id;
  }
  return chain;
}

/**
 * "Post 3 reels → 500 followers". Kurz (short): nur das gewählte Ziel und das große ganz oben –
 * bei Woche → Monat → Jahr wäre die Zeile unter einer Aufgabe sonst zu lang.
 */
export function chainText(chain: Goal[], short = false): string {
  const list = short && chain.length > 2 ? [chain[0], chain[chain.length - 1]] : chain;
  return list.map((g) => g.title).join(" → ");
}

/** Ziele, mit denen man eine Aufgabe verbinden kann: offene Wochenziele, dann Monat, dann Jahr. */
export function goalOptions(current: { week: Goal[]; month: Goal | null; year: Goal | null }): Goal[] {
  return [...current.week, current.month, current.year].filter((g): g is Goal => !!g && g.status === "active");
}

/** Wie viele Aufgaben zahlen auf jedes Ziel ein (auch über die Kette: Wochenziel → Monatsziel)? */
export function countTowardGoals(tasks: { goal_id: string | null; status: string }[], goals: GoalMap) {
  const counts = new Map<string, { done: number; total: number }>();
  for (const task of tasks) {
    if (task.status === "dropped") continue;
    for (const goal of goalChain(task.goal_id, goals)) {
      const c = counts.get(goal.id) ?? { done: 0, total: 0 };
      c.total++;
      if (task.status === "done") c.done++;
      counts.set(goal.id, c);
    }
  }
  return counts;
}
