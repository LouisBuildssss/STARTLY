import "server-only";
import { habitTask, MAX_HABITS, readHabit } from "@/lib/habit";
import type { createAdminClient } from "@/lib/supabase/admin";
import { isValidTimeZone, todayKey } from "@/lib/time";
import type { Habit } from "@/lib/types";

const PAGE = 500;

function chunks<T>(list: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
}

/**
 * Legt für alle Gewohnheiten die Aufgabe von heute an (nach der Ortszeit jedes Nutzers), falls es sie
 * noch nicht gibt. Darf beliebig oft laufen: Die id steht fest, doppelte werden übersprungen.
 */
export async function createHabitTasks(admin: ReturnType<typeof createAdminClient>): Promise<number> {
  const byUser = new Map<string, Habit[]>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin
      .from("questionnaire_answers")
      .select("id, user_id, answers")
      .eq("answers->>kind", "habit")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    for (const row of data as { id: string; user_id: string; answers: unknown }[]) {
      const habit = readHabit(row);
      const list = byUser.get(row.user_id) ?? [];
      if (habit && list.length < MAX_HABITS) byUser.set(row.user_id, [...list, habit]);
    }
    if (data.length < PAGE) break;
  }

  const rows: { row: ReturnType<typeof habitTask> & { user_id: string }; target: Habit["target"] }[] = [];
  for (const ids of chunks([...byUser.keys()], 200)) {
    const { data, error } = await admin.from("profiles").select("id, timezone").in("id", ids);
    if (error) throw error;
    for (const profile of data as { id: string; timezone: string }[]) {
      if (!isValidTimeZone(profile.timezone)) continue;
      const day = todayKey(profile.timezone);
      for (const habit of byUser.get(profile.id) ?? []) {
        if (habit.from > day) continue;
        rows.push({ row: { ...habitTask(habit, day, profile.timezone), user_id: profile.id }, target: habit.target });
      }
    }
  }

  let created = 0;
  for (const part of chunks(rows, PAGE)) {
    const { data, error } = await admin
      .from("tasks")
      .upsert(
        part.map((x) => x.row),
        { onConflict: "id", ignoreDuplicates: true },
      )
      .select("id");
    if (error) throw error;
    const fresh = new Set((data as { id: string }[]).map((x) => x.id));
    created += fresh.size;
    const targets = part.flatMap(({ row, target }) =>
      target && fresh.has(row.id) ? [{ user_id: row.user_id, answers: { kind: "target", taskId: row.id, target } }] : [],
    );
    if (targets.length === 0) continue;
    const { error: targetError } = await admin.from("questionnaire_answers").insert(targets);
    if (targetError) throw targetError;
  }
  return created;
}
