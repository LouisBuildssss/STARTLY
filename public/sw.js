// Service Worker: ein kleines Hilfsprogramm, das der Browser im Hintergrund
// laufen lässt – auch wenn die App geschlossen ist. Es nimmt Mitteilungen
// entgegen, zeigt sie an und reagiert, wenn man sie antippt.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const supportsActions = typeof Notification !== "undefined" && "maxActions" in Notification && Notification.maxActions > 0;

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Laurive", body: event.data ? event.data.text() : "" };
  }

  const options = {
    body: data.body || "",
    icon: "/icons/laurive-black-192.png",
    badge: "/icons/laurive-badge-96.png",
    tag: data.tag,
    renotify: Boolean(data.tag),
    data: { url: data.url || "/today", taskId: data.taskId },
  };
  // Alarm: bleibt auf dem Bildschirm, bis man tippt, und vibriert kräftig
  // (Android und Computer – das iPhone ignoriert beides und spielt seinen Mitteilungston).
  if (data.alarm) {
    options.requireInteraction = true;
    options.vibrate = [600, 200, 600, 200, 600];
  }
  if (supportsActions && Array.isArray(data.actions)) options.actions = data.actions;

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(data.title || "Laurive", options);
      // Zahl am App-Symbol (wo unterstützt).
      if (typeof data.badge === "number" && self.navigator.setAppBadge) {
        try {
          if (data.badge > 0) await self.navigator.setAppBadge(data.badge);
          else await self.navigator.clearAppBadge();
        } catch {}
      }
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  const { url, taskId } = event.notification.data || {};
  event.notification.close();

  // Knöpfe in der Mitteilung (Android): direkt erledigen, ohne die App zu öffnen.
  if ((event.action === "done" || event.action === "snooze") && taskId) {
    event.waitUntil(
      fetch("/api/tasks/action", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, action: event.action }),
      }).catch(() => {}),
    );
    return;
  }

  // Antippen: App öffnen (oder nach vorne holen) und die richtige Seite zeigen.
  event.waitUntil(
    (async () => {
      const target = new URL(url || "/today", self.location.origin).href;
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) return client.navigate(target);
          return;
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});
