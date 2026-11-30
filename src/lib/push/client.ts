// Mitteilungen im Browser einschalten und das Gerät beim Server anmelden.
import { isIOS, isStandalone } from "@/lib/platform";

export type PushState = "unsupported" | "needs-install" | "denied" | "off" | "on";
/** Ergebnis beim Einschalten: wie PushState, plus "dismissed" = Frage weggeklickt/nicht beantwortet. */
export type EnableResult = PushState | "dismissed";

function supported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

/** Wartet, bis das Hilfsprogramm (Service Worker) bereit ist – höchstens 10 Sekunden. */
async function readyRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (!existing) await registerServiceWorker();
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("service worker timeout")), 10_000));
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

export async function getPushState(): Promise<PushState> {
  if (isIOS() && !isStandalone()) return "needs-install";
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function sendToServer(sub: PushSubscription) {
  const json = sub.toJSON();
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: json.keys,
      deviceInfo: navigator.userAgent.slice(0, 200),
    }),
  });
  if (!res.ok) throw new Error("subscribe failed");
}

/**
 * Fragt nach der Erlaubnis und meldet das Gerät an.
 * Muss direkt von einem Knopfdruck aufgerufen werden.
 */
export async function enablePush(): Promise<EnableResult> {
  // Nur schnelle, synchrone Prüfungen vor der Frage: Das iPhone zeigt die Frage
  // nur, wenn sie SOFORT beim Antippen kommt. Schon ein kurzes Warten davor
  // (z. B. auf eine Datenbank-Antwort) führt dazu, dass gar nichts passiert.
  if (isIOS() && !isStandalone()) return "needs-install";
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";

  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission === "denied") return "denied";
  if (permission !== "granted") return "dismissed";

  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key) throw new Error("VAPID public key missing");

  const reg = await readyRegistration();
  const existing = await reg.pushManager.getSubscription();
  const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToBytes(key) }));
  await sendToServer(sub);
  return "on";
}

/** Beim App-Start: Wenn Mitteilungen schon erlaubt sind, Gerät (erneut) beim Server anmelden. */
export async function syncPushSubscription() {
  if (!supported() || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (sub) await sendToServer(sub).catch(() => {});
}
