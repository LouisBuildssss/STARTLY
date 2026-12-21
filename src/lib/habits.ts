// Gewohnheiten lesen und speichern (läuft im Browser). Was dahintersteckt: siehe habit.ts.
// Gespeichert als Dokument mit kind "habit" (siehe docs.ts). Die Aufgaben für den Tag legt der
// Server an (/api/cron/tick), damit die Erinnerung auch kommt, wenn man die App nicht öffnet –
// und die App selbst, damit man nicht auf den Server warten muss.

import { createClient } from "@/lib/supabase/client";
import { fetchTasksForDay, updateTask } from "@/lib/data";
import { addTargets, setTarget } from "@/lib/docs";
import { habitStart, habitTask, habitTaskDay, habitTaskId, readHabit } from "@/lib/habit";
import { dateKey, todayKey, toUtcIso } from "@/lib/time";
import type { Habit, Target, Task, TaskStatus } from "@/lib/types";

const docs = () => createClient().from("questionnaire_answers");
const tasks = () => createClient().from("tasks");

export async function fetchHabits(): Promise<Habit[]> {
  const { data, error } = await docs().select("id, answers").eq("answers->>kind", "habit");
  if (error) throw error;
  return (data as { id: string; answers: unknown }[])
    .map(readHabit)
    .filter((h) => h !== null)
    .sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title));
}

/** Aufgaben für einen Tag anlegen, falls es sie noch nicht gibt. Gibt zurück, wie viele neu sind. */
async function createDay(habits: Habit[], day: string, tz: string): Promise<number> {
  const due = habits.filter((h) => h.from <= day);
  if (due.length === 0) return 0;
  const { data, error } = await tasks()
    .upsert(
      due.map((h) => habitTask(h, day, tz)),
      { onConflict: "id", ignoreDuplicates: true },
    )
    .select("id");
  if (error) throw error;
  // Nur für wirklich neue Aufgaben – sonst stünde der Timer zweimal da, wenn der Server schneller war.
  const created = new Set((data as { id: string }[]).map((x) => x.id));
  await addTargets(
    due.flatMap((h) => {
      const taskId = habitTaskId(h.id, day);
      return h.target && created.has(taskId) ? [{ taskId, target: h.target }] : [];
    }),
  );
  return created.size;
}

/** Aufgaben von heute, samt Gewohnheiten. */
export async function fetchToday(tz: string): Promise<{ day: string; tasks: Task[]; habits: Habit[] }> {
  const day = todayKey(tz);
  // Auch Übersprungenes holen, sonst sähe es so aus, als würde die Aufgabe noch fehlen.
  const [all, habits] = await Promise.all([fetchTasksForDay(day, tz, true), fetchHabits()]);
  const there = new Set(all.map((x) => x.id));
  const missing = habits.filter((h) => !there.has(habitTaskId(h.id, day)));
  const added = await createDay(missing, day, tz);
  return { day, tasks: added > 0 ? await fetchTasksForDay(day, tz) : all.filter((x) => x.status !== "dropped"), habits };
}

/** Neue Gewohnheit. Ihr erster Tag steht in "from". */
export async function addHabit(input: { title: string; time: string; target: Target | null; day: string }, tz: string): Promise<Habit> {
  const from = habitStart(input.day, input.time, tz, Date.now());
  const habit: Habit = { id: crypto.randomUUID(), title: input.title.trim().slice(0, 200), time: input.time, target: input.target, from };
  await save(habit);
  // Klappt das nicht, ist die Gewohnheit trotzdem gespeichert – die Aufgabe entsteht beim nächsten Laden.
  await createDay([habit], todayKey(tz), tz).catch(() => 0);
  return habit;
}

async function save({ id, title, time, target, from }: Habit): Promise<void> {
  const { error } = await docs().upsert({ id, answers: { kind: "habit", title, time, target, from } });
  if (error) throw error;
}

/** Gewohnheit ändern. Die Aufgabe von heute zieht mit, wenn sie noch offen und die neue Uhrzeit nicht schon vorbei ist. */
export async function updateHabit(habit: Habit, tz: string): Promise<void> {
  await save(habit);
  const day = todayKey(tz);
  const id = habitTaskId(habit.id, day);
  const { data, error } = await tasks().select("status, scheduled_at").eq("id", id).maybeSingle();
  if (error) throw error;
  if (data?.status !== "open") return;
  const at = toUtcIso(day, habit.time, tz);
  const keepTime = Date.parse(at) < Date.now() || Date.parse(at) === Date.parse(data.scheduled_at as string);
  await updateTask(id, { title: habit.title, ...(keepTime ? {} : { scheduled_at: at }) });
  await setTarget(id, habit.target);
}

/** Gewohnheit beenden. Was schon geschafft ist, bleibt in der Statistik. */
export async function deleteHabit(habit: Habit, tz: string): Promise<void> {
  const { error } = await docs().delete().eq("id", habit.id).eq("answers->>kind", "habit");
  if (error) throw error;
  const { error: taskError } = await tasks()
    .delete()
    .eq("id", habitTaskId(habit.id, todayKey(tz)))
    .eq("status", "open");
  if (taskError) throw taskError;
}

/** Wie lief es an den letzten Tagen? (höchstens gut ein Jahr) */
export async function fetchHabitDays(habit: Habit, today: string): Promise<Map<string, TaskStatus>> {
  const { data, error } = await tasks()
    .select("id, status")
    .gte("id", habitTaskId(habit.id, habit.from < today ? habit.from : today))
    .lte("id", habitTaskId(habit.id, today))
    .order("id", { ascending: false })
    .limit(400);
  if (error) throw error;
  return new Map((data as Pick<Task, "id" | "status">[]).map((x) => [habitTaskDay(x.id), x.status]));
}

/** Ist diese Uhrzeit heute schon vorbei? */
export function isOver(time: string, tz: string): boolean {
  const now = Date.now();
  return habitStart(dateKey(now, tz), time, tz, now) !== dateKey(now, tz);
}
