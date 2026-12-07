import "server-only";
import * as webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";

// Verschickt Mitteilungen ("Web Push") an die Handys der Nutzer.
// Die VAPID-Schlüssel sind wie ein Ausweis unseres Servers gegenüber
// Apple/Google: Nur wer den privaten Schlüssel hat, darf unseren Nutzern Mitteilungen schicken.

export type PushPayload = {
  title: string;
  body: string;
  url: string; // welche Seite beim Antippen aufgeht
  tag?: string; // gleiche Tags ersetzen sich, statt sich zu stapeln
  badge?: number; // Zahl am App-Symbol
  taskId?: string; // für die Knöpfe "Done" / "In 15 min" (Android)
  actions?: { action: string; title: string }[];
  alarm?: boolean; // Alarm: bleibt stehen, bis man tippt, und vibriert (wo möglich)
};

type Subscription = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };

let configured = false;
function configure() {
  if (configured) return;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) throw new Error("VAPID-Schlüssel fehlen");
  webpush.setVapidDetails(subject, publicKey, privateKey);
  configured = true;
}

/** Holt alle Push-Abos der angegebenen Nutzer, gruppiert nach Nutzer. */
export async function loadSubscriptions(admin: SupabaseClient, userIds: string[]) {
  const byUser = new Map<string, Subscription[]>();
  if (userIds.length === 0) return byUser;
  const { data, error } = await admin
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth")
    .in("user_id", [...new Set(userIds)]);
  if (error) throw error;
  for (const sub of data as Subscription[]) {
    const list = byUser.get(sub.user_id) ?? [];
    list.push(sub);
    byUser.set(sub.user_id, list);
  }
  return byUser;
}

/**
 * Schickt eine Mitteilung an alle Geräte. Abgelaufene Abos (Fehler 404/410)
 * werden gelöscht. Gibt die Anzahl erfolgreich verschickter Mitteilungen zurück.
 */
export async function sendToSubscriptions(
  admin: SupabaseClient,
  subs: Subscription[],
  payload: PushPayload,
): Promise<number> {
  configure();
  let sent = 0;
  const expired: string[] = [];
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 30, urgency: "high" },
        );
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) expired.push(sub.id);
        else console.error("push failed", status, (err as Error).message);
      }
    }),
  );
  if (expired.length > 0) await admin.from("push_subscriptions").delete().in("id", expired);
  return sent;
}
