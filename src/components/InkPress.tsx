"use client";
// "Tinte": Drückt man auf einen Knopf (Attribut data-ink), läuft vom Finger aus ein Kreis
// durch den Knopf und kehrt ihn um (Schwarz wird Weiß und andersherum). Beim Loslassen
// zieht er sich zum Finger zurück. Gilt für die ganze App – ein einziger Lauscher im
// Root-Layout, die Knöpfe selbst müssen nichts tun. Fläche und Mischmodus: globals.css.
//
// data-ink          → sofort beim Drücken
// data-ink="click"  → erst beim Antippen (für ganze Zeilen, sonst blitzen sie beim Scrollen)
// data-ink-stop     → Bereich innerhalb einer solchen Zeile, der nichts auslösen soll

import { useEffect } from "react";

/** Kurz warten, damit beim Wischen über einen Knopf nichts aufblitzt. */
const SCROLL_GUARD_MS = 45;

function flood(el: Element, clientX: number, clientY: number): Animation {
  const box = el.getBoundingClientRect();
  const x = clientX - box.left;
  const y = clientY - box.top;
  const radius = Math.ceil(Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y)));
  const at = `at ${x}px ${y}px`;
  return el.animate([{ clipPath: `circle(0px ${at})` }, { clipPath: `circle(${radius}px ${at})` }], {
    pseudoElement: "::after",
    duration: Math.min(380, 190 + radius * 0.6),
    easing: "cubic-bezier(0.3, 0.6, 0.3, 1)",
    fill: "forwards",
  });
}

/** Erst ganz durchlaufen lassen, dann zurückziehen – auch bei einem schnellen Tipp sieht man so alles. */
function drain(ink: Animation) {
  ink.finished
    .then(() => {
      ink.reverse();
      return ink.finished;
    })
    .then(() => ink.cancel())
    .catch(() => {}); // abgebrochen, z. B. weil der Knopf verschwunden ist
}

export function InkPress() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let pressed: { start: () => void; ink: Animation | null; timer: number } | null = null;

    function find(e: Event): HTMLElement | null {
      const hit = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-ink], [data-ink-stop]") : null;
      return hit && hit.hasAttribute("data-ink") && !hit.matches(":disabled") ? hit : null;
    }

    function down(e: PointerEvent) {
      if (e.button !== 0 || !e.isPrimary) return;
      const el = find(e);
      if (!el || el.dataset.ink === "click") return;
      const { clientX, clientY } = e;
      const press: NonNullable<typeof pressed> = {
        ink: null,
        start: () => (press.ink ??= flood(el, clientX, clientY)),
        timer: window.setTimeout(() => press.start(), SCROLL_GUARD_MS),
      };
      pressed = press;
    }
    function up() {
      if (!pressed) return;
      window.clearTimeout(pressed.timer);
      pressed.start();
      drain(pressed.ink!);
      pressed = null;
    }
    function cancel() {
      if (!pressed) return;
      window.clearTimeout(pressed.timer);
      if (pressed.ink) drain(pressed.ink);
      pressed = null;
    }
    function click(e: MouseEvent) {
      const el = find(e);
      if (el?.dataset.ink === "click" && e.detail > 0) drain(flood(el, e.clientX, e.clientY));
    }
    // Ohne diesen leeren Lauscher kennt Safari auf dem iPhone kein ":active" (Klasse "press").
    const touch = () => {};

    document.addEventListener("pointerdown", down);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", cancel);
    document.addEventListener("click", click);
    document.addEventListener("touchstart", touch, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", cancel);
      document.removeEventListener("click", click);
      document.removeEventListener("touchstart", touch);
    };
  }, []);

  return null;
}
