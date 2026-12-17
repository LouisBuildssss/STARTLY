// Wie die Zeilen in unseren Datenbank-Tabellen aussehen (für TypeScript).

export type Profile = {
  id: string;
  username: string;
  timezone: string;
  planning_time: string; // "07:00:00"
  review_time: string;
  nag_interval_minutes: number;
  nag_max: number;
  onboarding_done: boolean;
  created_at: string;
};

export type GoalLevel = "year" | "month" | "week";
export type GoalStatus = "active" | "done" | "dropped";

export type Goal = {
  id: string;
  user_id: string;
  level: GoalLevel;
  title: string;
  period_start: string; // "2026-11-23"
  parent_goal_id: string | null;
  status: GoalStatus;
  created_at: string;
};

export type TaskStatus = "open" | "done" | "dropped";

export type Task = {
  id: string;
  user_id: string;
  title: string;
  scheduled_at: string; // UTC
  goal_id: string | null;
  status: TaskStatus;
  reminders_sent: number;
  last_reminded_at: string | null;
  snoozed_until: string | null;
  done_at: string | null;
  created_at: string;
};

/** Ziel einer Aufgabe: Dauer (amount = Minuten) oder Anzahl (amount = z. B. 30 Liegestütze). */
export type Target = { type: "time" | "count"; amount: number };

/** Eine Gewohnheit: steht ab "from" jeden Tag auf Today und erinnert (siehe src/lib/habit.ts). */
export type Habit = {
  id: string;
  title: string;
  time: string; // "18:00", Ortszeit
  from: string; // erster Tag, "2026-12-18"
  target: Target | null;
};

/** Eine gemessene Fokus-Zeit (Timer oder Zähler zu einer Aufgabe). */
export type FocusEntry = {
  taskId: string;
  title: string;
  type: Target["type"];
  day: string; // "2026-12-15"
  secs: number;
  count: number;
};

/** Eine Aufgabe, wie sie die KI oder das Formular vorschlägt (noch nicht gespeichert). */
export type DraftTask = {
  key: string;
  title: string;
  time: string; // "HH:mm"
  goal_id: string | null;
  target?: Target | null;
};
