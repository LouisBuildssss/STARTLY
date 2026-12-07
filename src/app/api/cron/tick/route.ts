import { timingSafeEqual } from "node:crypto";
import { buddyNamesFor } from "@/lib/buddy";
import { loadSubscriptions, sendToSubscriptions, type PushPayload } from "@/lib/push/server";
import { cleanupRateLimits, createAdminClient } from "@/lib/supabase/admin";
import { formatTime } from "@/lib/time";
import { t } from "@/messages/en";

// Der "Wecker" auf dem Server: Supabase ruft diese Adresse jede Minute auf.
// 1. Erinnerungen für fällige Aufgaben (mit Nachhaken)
// 2. Planungs-, Wochen-, Monats- und Rückblick-Mitteilungen nach Ortszeit
// Geschützt mit einem geheimen Passwort (CRON_SECRET), damit nicht jeder sie auslösen kann.

type DueReminder = {
  task_id: string;
  user_id: string;
  title: string;
  reminder_number: number;
  nag_max: number;
  open_today: number;
};

type ScheduledNotification = { user_id: string; kind: "planning" | "weekly" | "monthly" | "review"; open_today: number };

type BuddyAlert = { task_id: string; user_id: string; buddy_id: string; username: string; scheduled_at: string; timezone: string };

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** Text der n-ten Erinnerung – wird mit jedem Mal drängender, die letzte droht mit dem Aufpasser. */
function reminderText(r: DueReminder, buddyName: string | null): { title: string; body: string } {
  const n = Math.max(1, r.reminder_number);
  const isLast = n >= r.nag_max;
  const steps = t.push.nag;
  const title =
    n === 1 ? steps[0].title(r.title) : isLast ? t.push.last(r.title) : n <= steps.length ? steps[n - 1].title(r.title) : t.push.nagLater(n, r.nag_max, r.title);
  const body = isLast
    ? buddyName
      ? t.push.lastBodyBuddy(buddyName)
      : t.push.lastBody
    : n <= steps.length
      ? steps[n - 1].body
      : t.push.nagLaterBody;
  return { title, body };
}

function reminderPayload(r: DueReminder, buddyName: string | null = null): PushPayload {
  const { title, body } = reminderText(r, buddyName);
  return {
    title,
    body,
    url: `/today?task=${r.task_id}`,
    tag: `task-${r.task_id}`,
    badge: r.open_today,
    taskId: r.task_id,
    actions: [
      { action: "done", title: t.push.actionDone },
      { action: "snooze", title: t.push.actionSnooze },
    ],
  };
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

  // Aufpasser-Freunde: wer alle Erinnerungen ignoriert hat, verpetzt sich selbst.
  // Fehler hier dürfen die normalen Erinnerungen nie aufhalten.
  let alerts: BuddyAlert[] = [];
  const { data: alertRows, error: aErr } = await admin.rpc("claim_buddy_alerts");
  if (aErr) console.error("cron: buddy alerts failed", aErr);
  else alerts = (alertRows ?? []) as BuddyAlert[];

  // Für die letzte Erinnerung: den Namen des Aufpassers nennen ("… sonst erfährt es max").
  const lastOnes = due.filter((r) => r.reminder_number >= r.nag_max).map((r) => r.user_id);
  const buddyNames = await buddyNamesFor(admin, lastOnes).catch(() => new Map<string, string>());

  const subs = await loadSubscriptions(admin, [
    ...due.map((r) => r.user_id),
    ...planned.map((n) => n.user_id),
    ...alerts.map((a) => a.buddy_id),
  ]);

  let sent = 0;
  const jobs: Promise<number>[] = [];
  for (const r of due) {
    const list = subs.get(r.user_id);
    if (list) jobs.push(sendToSubscriptions(admin, list, reminderPayload(r, buddyNames.get(r.user_id) ?? null)));
  }
  for (const a of alerts) {
    const list = subs.get(a.buddy_id);
    if (list) {
      jobs.push(
        sendToSubscriptions(admin, list, {
          title: t.buddy.alertTitle(a.username),
          body: t.buddy.alertBody(formatTime(a.scheduled_at, a.timezone)),
          url: "/today",
          tag: `buddy-${a.task_id}`,
        }),
      );
    }
  }
  for (const n of planned) {
    const list = subs.get(n.user_id);
    if (list) jobs.push(sendToSubscriptions(admin, list, scheduledPayload(n)));
  }
  for (const count of await Promise.all(jobs)) sent += count;

  // Einmal pro Stunde alte Versuchs-Zähler löschen (Datensparsamkeit).
  if (new Date().getUTCMinutes() === 0) await cleanupRateLimits();

  return Response.json({ reminders: due.length, scheduled: planned.length, buddyAlerts: alerts.length, sent });
}
