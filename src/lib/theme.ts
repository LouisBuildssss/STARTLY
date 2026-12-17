"use client";
// Hell, Dunkel oder Automatisch (wie das Handy). Gilt pro Gerät und steht in localStorage.
// Was gerade gilt, steht an <html data-theme="light|dark">; die Farben dazu in globals.css.
import { useSyncExternalStore } from "react";
import { THEME_KEY as KEY } from "@/lib/themeScript";

export type ThemeChoice = "light" | "dark" | "auto";

function read(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "light" || saved === "dark" ? saved : "auto";
  } catch {
    return "auto";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(KEY, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(KEY, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export const useTheme = (): ThemeChoice => useSyncExternalStore(subscribe, read, () => "auto");

/** Umschalten. Die neue Farbe läuft wie Tinte vom Finger aus über den Bildschirm (wo das Gerät es kann). */
export function chooseTheme(next: ThemeChoice, from: { x: number; y: number }) {
  const apply = () => {
    try {
      if (next === "auto") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, next);
    } catch {
      // Speicher gesperrt (z. B. privater Modus) – dann bleibt es beim Handy-Modus
    }
    window.dispatchEvent(new Event(KEY));
  };

  const dark = next === "dark" || (next === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const same = dark === (document.documentElement.dataset.theme === "dark");
  if (same || !document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();

  const radius = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y));
  const at = `at ${from.x}px ${from.y}px`;
  document
    .startViewTransition(apply)
    .ready.then(() =>
      document.documentElement.animate([{ clipPath: `circle(0px ${at})` }, { clipPath: `circle(${radius}px ${at})` }], {
        pseudoElement: "::view-transition-new(root)",
        duration: 620,
        easing: "cubic-bezier(0.45, 0, 0.2, 1)",
      }),
    )
    .catch(() => {}); // übersprungen, z. B. weil die App im Hintergrund ist – umgestellt ist trotzdem
}
