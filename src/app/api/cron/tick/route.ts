import { timingSafeEqual } from "node:crypto";
import { chainText, goalChain, loadGoalTree } from "@/lib/goalChain";
import { createHabitTasks } from "@/lib/habitsServer";
import { loadSubscriptions, sendToSubscriptions, type PushPayload } from "@/lib/push/server";
import { cleanupRateLimits, createAdminClient } from "@/lib/supabase/admin";
import { t } from "@/messages/en";

// Der "Wecker" auf dem Server: Supabase ruft diese Adresse jede Minute auf.
// 1. Aufgaben: Zur Uhrzeit klingelt es 5-mal hintereinander. Ist die Aufgabe nach dem
//    eingestellten Abstand (Standard 5 Min) noch offen, kommt ein ALARM, der wieder
//    mehrmals klingelt – und danach nach jedem Abstand, bis zum Maximum.
//    Wer den Alarm in den Einstellungen ausgeschaltet hat, bekommt stattdessen leise Erinnerungen.
// 2. Gewohnheiten: alle 5 Minuten nachsehen, ob die Aufgaben für heute schon angelegt sind.
// 3. Planungs-, Wochen-, Monats- und Rückblick-Mitteilungen nach Ortszeit
// Geschützt mit einem geheimen Passwort (CRON_SECRET), damit nicht jeder sie auslösen kann.

// Ein Alarm klingelt mehrmals – das Klingeln dauert ein paar Sekunden.
export const maxDuration = 30;

/** So oft klingelt ein Alarm hintereinander (jedes Mal mit Mitteilungston). */
const ALARM_RINGS = 5;
/** Abstand zwischen zwei Klingeln. */
const RING_GAP_MS = 2000;

type DueReminder = {
  task_id: string;
  user_id: string;
  title: string;
  reminder_number: number;
  nag_max: number;
  open_today: number;
};

type ScheduledNotification = { user_id: string; kind: "planning" | "weekly" | "monthly" | "review"; open_today: number };

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Alarm an (Standard): schon zur Uhrzeit klingelt es mehrmals hintereinander, danach
 * nach jedem Abstand wieder als ALARM. Alarm aus: je eine leise Erinnerung.
 */
function reminderPayload(r: DueReminder, minutesLate: number, interval: number, alarmOn: boolean, why?: string): PushPayload {
  const p = reminderPayloadPlain(r, minutesLate, interval, alarmOn);
  // Ziel-Kette: in der Mitteilung steht auch, wofür die Aufgabe ist.
  return why ? { ...p, body: `${p.body}\n${t.push.forGoal(why)}` } : p;
}

function reminderPayloadPlain(r: DueReminder, minutesLate: number, interval: number, alarmOn: boolean): PushPayload {
  const actions = [
    { action: "done", title: t.push.actionDone },
    { action: "snooze", title: t.push.actionSnooze },
  ];
  if (!alarmOn) {
    const first = r.reminder_number <= 1;
    return {
      title: first ? t.push.first(r.title) : t.push.again(r.title),
      body: first ? t.push.firstBodyGentle : t.push.againBody(minutesLate),
      url: `/today?task=${r.task_id}`,
      tag: `task-${r.task_id}`,
      badge: r.open_today,
      taskId: r.task_id,
      actions,
    };
  }
  if (r.reminder_number <= 1) {
    return {
      title: t.push.first(r.title),
      body: t.push.firstBody(interval),
      url: `/today?alarm=${r.task_id}`,
      tag: `alarm-${r.task_id}`,
      badge: r.open_today,
      taskId: r.task_id,
      actions,
      alarm: true,
    };
  }
  const isLast = r.reminder_number >= r.nag_max;
  return {
    title: t.push.alarmTitle(r.title),
    body: isLast ? t.push.lastAlarmBody(minutesLate) : t.push.alarmBody(minutesLate),
    url: `/today?alarm=${r.task_id}`,
    tag: `alarm-${r.task_id}`,
    badge: r.open_today,
    taskId: r.task_id,
    actions,
    alarm: true,
  };
}

/** Wer hat den Alarm in den Einstellungen ausgeschaltet? (steht in user_metadata.alarm_enabled) */
async function alarmOffUsers(admin: ReturnType<typeof createAdminClient>, userIds: string[]): Promise<Set<string>> {
  const off = new Set<string>();
  await Promise.all(
    userIds.map(async (id) => {
      const { data } = await admin.auth.admin.getUserById(id);
      if (data.user?.user_metadata?.alarm_enabled === false) off.add(id);
    }),
  );
  return off;
}

function scheduledPayload(n: ScheduledNotification): PushPayload {
  switch (n.kind) {
    case "planning":
      return { title: t.push.planningTitle, body: t.push.planningBody, url: "/plan", tag: "planning", badge: n.open_today };
    case "weekly":
      return { title: t.push.weeklyTitle, body: t.push.weeklyBody, url: "/week", tag: "weekly", badge: n.open_today };
    case "monthly":
      return { title: t.push.monthlyTitle, body: t.push.monthlyBody, url: "/goals", tag: "monthly", badge: n.open_today };
    case "review":
      return {
        title: t.push.reviewTitle,
        body: t.push.reviewBody(n.open_today),
        url: "/review",
        tag: "review",
        badge: n.open_today,
      };
  }
}

export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ error: "unauthorized" }, { status: 401 });

  const admin = createAdminClient();

  // Vor den Erinnerungen, damit eine Gewohnheit um Mitternacht gleich mitzählt.
  // Klappt es nicht, sollen die normalen Erinnerungen trotzdem rausgehen.
  let habits = 0;
  if (new Date().getUTCMinutes() % 5 === 0) {
    try {
      habits = await createHabitTasks(admin);
    } catch (error) {
      console.error("cron: habits failed", error);
    }
  }

  const [{ data: reminders, error: rErr }, { data: scheduled, error: sErr }] = await Promise.all([
    admin.rpc("claim_due_reminders"),
    admin.rpc("claim_scheduled_notifications"),
  ]);
  if (rErr || sErr) {
    console.error("cron: claim failed", rErr ?? sErr);
    return Response.json({ error: "error" }, { status: 500 });
  }

  const due = (reminders ?? []) as DueReminder[];
  const planned = (scheduled ?? []) as ScheduledNotification[];

  // Für die Texte: wie spät ist die Aufgabe, und nach wie vielen Minuten kommt der Alarm?
  const startedAt = new Map<string, number>();
  const intervals = new Map<string, number>();
  const whyText = new Map<string, string>(); // Aufgabe → "Post 3 reels → 500 followers"
  let alarmOff = new Set<string>();
  if (due.length > 0) {
    const userIds = [...new Set(due.map((r) => r.user_id))];
    const [{ data: taskRows }, { data: profileRows }, off] = await Promise.all([
      admin
        .from("tasks")
        .select("id, scheduled_at, goal_id")
        .in(
          "id",
          due.map((r) => r.task_id),
        ),
      admin.from("profiles").select("id, nag_interval_minutes").in("id", userIds),
      alarmOffUsers(admin, userIds),
    ]);
    for (const row of taskRows ?? []) startedAt.set(row.id as string, new Date(row.scheduled_at as string).getTime());
    for (const row of profileRows ?? []) intervals.set(row.id as string, row.nag_interval_minutes as number);
    alarmOff = off;
    // Ziele zu den Aufgaben – klappt das nicht, gehen die Erinnerungen eben ohne raus.
    try {
      const goals = await loadGoalTree(
        admin,
        (taskRows ?? []).map((row) => row.goal_id as string | null),
      );
      for (const row of taskRows ?? []) {
        const text = chainText(goalChain(row.goal_id as string | null, goals), true);
        if (text) whyText.set(row.id as string, text);
      }
    } catch (error) {
      console.error("cron: goals failed", error);
    }
  }

  const subs = await loadSubscriptions(admin, [...due.map((r) => r.user_id), ...planned.map((n) => n.user_id)]);

  let sent = 0;
  let alarms = 0;
  const jobs: Promise<number>[] = [];
  for (const r of due) {
    const start = startedAt.get(r.task_id) ?? Date.now();
    const minutesLate = Math.max(0, Math.round((Date.now() - start) / 60_000));
    const payload = reminderPayload(r, minutesLate, intervals.get(r.user_id) ?? 10, !alarmOff.has(r.user_id), whyText.get(r.task_id));
    if (payload.alarm) alarms++;
    const list = subs.get(r.user_id);
    if (!list) continue;
    if (!payload.alarm) {
      jobs.push(sendToSubscriptions(admin, list, payload));
      continue;
    }
    // ALARM: mehrmals klingeln. Jedes Klingeln ist eine eigene Mitteilung (eigener Tag),
    // damit das Handy jedes Mal einen Ton spielt. Beim Öffnen der App räumt sie die Stapel auf.
    jobs.push(
      (async () => {
        let count = 0;
        for (let ring = 0; ring < ALARM_RINGS; ring++) {
          if (ring > 0) await sleep(RING_GAP_MS);
          count += await sendToSubscriptions(admin, list, { ...payload, tag: `${payload.tag}-${r.reminder_number}-${ring}` });
        }
        return count;
      })(),
    );
  }
  for (const n of planned) {
    const list = subs.get(n.user_id);
    if (list) jobs.push(sendToSubscriptions(admin, list, scheduledPayload(n)));
  }
  for (const count of await Promise.all(jobs)) sent += count;

  // Einmal pro Stunde alte Versuchs-Zähler löschen (Datensparsamkeit).
  if (new Date().getUTCMinutes() === 0) await cleanupRateLimits();

  return Response.json({ reminders: due.length, alarms, scheduled: planned.length, sent, habits });
}
