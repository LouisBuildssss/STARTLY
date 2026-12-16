"use client";
// Bewegte Bausteine mit der Bibliothek "Motion" (motion.dev). Alles, was federn, sich ziehen
// lassen oder beim Verschwinden noch etwas tun soll. Einfache Einblendungen stehen in globals.css.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, LazyMotion, MotionConfig, animate, domMax, useMotionTemplate, useMotionValue, useTransform } from "motion/react";
import * as m from "motion/react-m";

export { AnimatePresence, m };

/** Einmal im Root-Layout: stellt Motion bereit und beachtet "Bewegung reduzieren" vom Handy. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}

/**
 * Schwarzer Block, der hinter "index" von "count" gleich breiten Feldern gleitet. Die vordere Kante
 * ist schneller als die hintere – dadurch dehnt er sich kurz wie ein Tropfen. Darüber gehört
 * der Inhalt in einer "invert-layer", dann dreht sich die Schrift an der Kante um.
 *
 * Für Grün denselben Block noch einmal mit "tint" NACH der invert-layer einsetzen:
 * <InkBlock …/> <div className="invert-layer">…</div> <InkBlock tint …/>
 */
export function InkBlock({ index, count, tint = false }: { index: number; count: number; tint?: boolean }) {
  const left = useMotionValue((index / count) * 100);
  const right = useMotionValue(100 - ((index + 1) / count) * 100);
  const last = useRef(index);

  useEffect(() => {
    if (last.current === index) return;
    const toRight = index > last.current;
    last.current = index;
    const front = { type: "spring", stiffness: 620, damping: 44 } as const;
    const back = { type: "spring", stiffness: 300, damping: 32 } as const;
    const a = animate(left, (index / count) * 100, toRight ? back : front);
    const b = animate(right, 100 - ((index + 1) / count) * 100, toRight ? front : back);
    return () => {
      a.stop();
      b.stop();
    };
  }, [index, count, left, right]);

  const clipPath = useMotionTemplate`inset(0 ${right}% 0 ${left}%)`;
  return (
    <m.span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${tint ? "leaf-tint" : "-z-10 bg-ink"}`}
      style={{ clipPath }}
    />
  );
}

/** Zahl, die hochzählt. "format" macht aus der Zwischenzahl den Text (z. B. "45 min"). */
export function CountUp({ value, format = (n) => String(Math.round(n)) }: { value: number; format?: (n: number) => string }) {
  const n = useMotionValue(0);
  const text = useTransform(n, (v) => format(v));
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      n.set(value);
      return;
    }
    const run = animate(n, value, { duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.1 });
    return () => run.stop();
  }, [n, value]);
  return (
    <>
      <span className="sr-only">{format(value)}</span>
      <m.span aria-hidden="true">{text}</m.span>
    </>
  );
}

/** Zahl, die beim Ändern weiterrollt: hoch = von unten, zurück = von oben. */
export function RollingNumber({ value, className = "" }: { value: number; className?: string }) {
  // Vorherige Zahl merken, um die Richtung zu kennen (Muster "State beim Zeichnen anpassen" aus der React-Doku).
  const [seen, setSeen] = useState({ value, dir: 1 });
  if (seen.value !== value) setSeen({ value, dir: value > seen.value ? 1 : -1 });
  const dir = seen.dir;
  return (
    <span className={`relative inline-flex overflow-hidden px-[0.06em] pb-[0.08em] ${className}`}>
      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <m.span
          key={value}
          custom={dir}
          variants={{
            enter: (d: number) => ({ y: `${d * 100}%` }),
            rest: { y: "0%" },
            exit: (d: number) => ({ y: `${d * -100}%` }),
          }}
          initial="enter"
          animate="rest"
          exit="exit"
          transition={{ type: "spring", stiffness: 520, damping: 38 }}
          className="block"
        >
          {value}
        </m.span>
      </AnimatePresence>
    </span>
  );
}

/** Klappt weich auf und zu (Höhe), z. B. die Zusatzfelder unter dem Schnell-Eingabefeld. */
export function Unfold({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <m.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 40, opacity: { duration: 0.2 } }}
          className="overflow-hidden"
        >
          {children}
        </m.div>
      )}
    </AnimatePresence>
  );
}

/** Überschrift, deren Wörter nacheinander hinter einer Kante hochsteigen. */
export function Words({ text, start = 0 }: { text: string; start?: number }) {
  return text.split(" ").map((word, i) => (
    <span key={`${i}-${word}`}>
      {i > 0 && " "}
      <span className="reveal inline-block" style={{ "--i": start + i } as CSSProperties}>
        {word}
      </span>
    </span>
  ));
}
