"use client";
// Android (Chrome, Samsung Internet …): Der Browser bietet von sich aus an, die App
// zu installieren ("beforeinstallprompt"). Wir fangen das ab, damit wir einen eigenen,
// gut sichtbaren Knopf "Install Laurive" zeigen können – ein Tipp, fertig.
// Das Ereignis kommt nur einmal pro Seitenaufruf und oft sehr früh. Deshalb hören wir
// schon beim Laden dieser Datei zu (sie wird über InstallPromptListener überall geladen).

import { useSyncExternalStore } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault(); // eigene Schaltfläche statt der kleinen Browser-Leiste
    deferred = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** true, wenn der Browser gerade eine Ein-Tipp-Installation anbietet. */
export function useCanPromptInstall(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => deferred !== null,
    () => false,
  );
}

/** Zeigt den Installations-Dialog des Browsers. */
export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!deferred) return "unavailable";
  const event = deferred;
  await event.prompt();
  const { outcome } = await event.userChoice;
  deferred = null; // der Dialog kann nur einmal benutzt werden
  notify();
  return outcome;
}
