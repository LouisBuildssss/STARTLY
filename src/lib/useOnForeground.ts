"use client";
import { useEffect } from "react";

/**
 * Lädt die Daten einer Seite: einmal beim Öffnen und jedes Mal, wenn die App
 * wieder in den Vordergrund kommt (z. B. nachdem man eine Mitteilung angetippt hat).
 * `load` muss mit useCallback stabil gehalten werden.
 */
export function usePageData(load: () => Promise<void> | void) {
  useEffect(() => {
    load();
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);
}
