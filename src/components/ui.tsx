"use client";
// Kleine Bausteine für die Oberfläche (Knöpfe, Eingabefelder, Karten …),
// damit alle Bildschirme gleich aussehen. Farben kommen aus globals.css.

import Link from "next/link";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  type TextareaHTMLAttributes,
} from "react";
import { useDragControls } from "motion/react";
import { LaurelWreath } from "@/components/LaurelWreath";
import { AnimatePresence, InkBlock, m } from "@/components/motion";
import { playTick, tapVibration } from "@/lib/alarmSound";

type Variant = "primary" | "secondary" | "ghost" | "inverse" | "stage" | "stageOutline";
type Size = "sm" | "md" | "lg" | "icon";

const off = "disabled:border-line disabled:bg-subtle disabled:text-ink-faint";
// Alle mit deckendem Hintergrund – sonst funktioniert die Tinte (InkPress) nicht.
const variants: Record<Variant, string> = {
  primary: `border-primary bg-primary text-on-primary hover:bg-primary-hover ${off}`,
  secondary: `border-ink bg-canvas text-ink hover:bg-subtle ${off}`,
  ghost: "border-transparent bg-canvas text-ink hover:bg-subtle disabled:text-ink-faint",
  /** Auf einer umgekehrten (schwarzen) Fläche. */
  inverse: "border-canvas bg-canvas text-ink disabled:opacity-40",
  /** Im Vollbild (Alarm, Timer) – dort ist der Hintergrund immer schwarz. */
  stage: "border-on-stage bg-on-stage text-stage disabled:opacity-40",
  stageOutline: "border-on-stage/45 bg-stage text-on-stage disabled:opacity-35",
};

const sizes: Record<Size, string> = {
  sm: "h-10 px-4 text-[15px]",
  md: "h-12 px-5 text-[15px]",
  lg: "h-[60px] px-6 text-[17px]",
  /** Quadratischer Knopf nur mit Symbol (z. B. "+"). */
  icon: "h-11 w-11 shrink-0",
};

const base =
  "press inline-flex items-center justify-center gap-2 border font-medium tracking-[-0.01em] disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button data-ink="" className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...props} />;
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className = "",
  children,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} data-ink="" className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}>
      {children}
    </Link>
  );
}

/**
 * Grundstil für Eingabefelder: nur eine Linie darunter, die beim Schreiben kräftiger wird. Ohne Größe
 * (die setzt man je nach Ort dazu). Schrift mindestens 16px – sonst zoomt das iPhone beim Antippen hinein.
 */
const inputFrame =
  "rounded-none border-0 border-b border-ink bg-transparent text-ink outline-none transition-shadow duration-300 placeholder:text-ink-faint focus:shadow-[inset_0_-1px_0_0_var(--color-ink)]";
export const inputBase = `${inputFrame} text-[16px]`;

/** Eingabefeld für Aufgaben-Titel – gleiche edle Schrift wie in der Aufgaben-Tabelle. */
export const taskInputBase = `${inputFrame} font-display text-[21px] placeholder:italic`;

/** Normales, volle Breite einnehmendes Eingabefeld. */
export const inputClass = `${inputBase} h-11 w-full`;

export function Field({
  label,
  hint,
  error,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string | null }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-[15px] text-ink-soft">{label}</span>
      <input className={inputClass} {...props} />
      {error ? (
        <span className="mt-2 block text-[15px] font-medium text-ink">{error}</span>
      ) : hint ? (
        <span className="mt-2 block text-[15px] leading-relaxed text-ink-faint">{hint}</span>
      ) : null}
    </label>
  );
}

/**
 * Textfeld, das mit dem Text nach unten wächst – damit man lange Aufgaben ganz sieht.
 * Enter macht keine neue Zeile, sondern ruft onEnter auf (z. B. Speichern).
 * Grundgröße wie ein normales Feld (h-11): eine Zeile mit py-[9px] + leading-[26px].
 */
export function AutoTextarea({
  value,
  onValue,
  onEnter,
  textareaRef,
  className = "",
  ...props
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & {
  value: string;
  onValue: (value: string) => void;
  onEnter?: () => void;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
}) {
  const own = useRef<HTMLTextAreaElement>(null);
  const ref = textareaRef ?? own;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";
      // leer: eine Zeile (sonst würde ein umbrechender Platzhalter das Feld vergrößern)
      if (el.value) el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    };
    fit();
    // Wird das Feld breiter/schmaler (z. B. andere Anordnung), Höhe neu anpassen
    let width = el.offsetWidth;
    const ro = new ResizeObserver(() => {
      if (el.offsetWidth === width) return;
      width = el.offsetWidth;
      fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, ref]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => onValue(e.target.value.replace(/\s*\n\s*/g, " "))}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          onEnter?.();
        }
      }}
      className={`block resize-none overflow-hidden py-[9px] leading-[26px] ${value ? "" : "whitespace-nowrap"} ${className}`}
      {...props}
    />
  );
}

export function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="block text-[15px] text-ink-soft">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} truncate pr-5`}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Ein Bereich der Seite: feine schwarze Linie, darunter (optional) die Überschrift, dann der Inhalt. */
export function Section({
  title,
  right,
  children,
  className = "",
}: {
  title?: ReactNode;
  right?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`pt-4 ${className}`}>
      {title && (
        <div className="mb-4 flex min-h-9 items-center justify-between gap-3">
          <h2 className="font-display text-[25px] leading-none">{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

/** Fehler: kein Rot, sondern umgekehrt – so übersieht man ihn trotzdem nicht. */
export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="wipe bg-primary px-4 py-3 text-[15px] leading-relaxed text-on-primary">
      {children}
    </p>
  );
}

/** Hinweis: kräftiger Strich links. */
export function Notice({ children }: { children: ReactNode }) {
  return <p className="border-l-[3px] border-ink py-0.5 pl-4 text-[15px] leading-relaxed text-ink">{children}</p>;
}

/** Ladezeichen: der Lorbeerkranz, dessen Blätter reihum aufleuchten. Erscheint erst nach einem kurzen Moment. */
export function Spinner({ label }: { label?: string }) {
  return (
    <div className="wait-in flex flex-1 items-center justify-center py-12" role="status">
      <LaurelWreath className="h-14 w-14 text-leaf" moving="wait" />
      <span className="sr-only">{label ?? "Loading"}</span>
    </div>
  );
}

/** Große Überschrift in der eleganten Serifenschrift, steigt beim Öffnen hinter einer Kante hoch. */
export function Display({ children, size = "text-[42px]", className = "" }: { children: ReactNode; size?: string; className?: string }) {
  return (
    <h1 className={`pb-[0.1em] font-display font-normal leading-[0.95] tracking-[-0.015em] text-balance ${size} ${className}`}>
      <span className="reveal block">{children}</span>
    </h1>
  );
}

/** back: Adresse, oder eine Funktion, wenn "zurück" auf derselben Seite bleibt. */
export function PageHeader({ title, back, right }: { title: string; back?: string | (() => void); right?: ReactNode }) {
  const arrow = <Icon d="M19 12H5M11 6l-6 6 6 6" className="h-[22px] w-[22px]" />;
  const look = "press -ml-3 mb-3 inline-flex h-11 w-11 items-center justify-center bg-canvas text-ink focus-visible:outline-2";
  return (
    <header>
      {typeof back === "function" ? (
        <button type="button" onClick={back} aria-label="Back" data-ink="" className={look}>
          {arrow}
        </button>
      ) : back ? (
        <Link href={back} aria-label="Back" data-ink="" className={look}>
          {arrow}
        </Link>
      ) : null}
      <div className="flex items-end justify-between gap-3">
        <Display>{title}</Display>
        {right}
      </div>
    </header>
  );
}

/**
 * Verschwindet ein Fenster (egal ob per X, Wischen oder nach dem Speichern), nimmt React es sofort weg.
 * Damit es trotzdem weich hinausfährt, bleibt für einen Moment eine reine Kopie stehen.
 */
function leaveGhost(overlay: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const panel = overlay.querySelector<HTMLElement>("[data-panel]");
  if (!panel) return;
  const scrolled = panel.scrollTop;
  const ghost = overlay.cloneNode(true) as HTMLElement;
  // Erst nachsehen, ob es wirklich weg ist (nicht nur ein Seitenwechsel im Hintergrund).
  queueMicrotask(() => {
    if (overlay.isConnected) return;
    const copy = ghost.querySelector<HTMLElement>("[data-panel]")!;
    ghost.inert = true;
    ghost.setAttribute("aria-hidden", "true");
    ghost.style.pointerEvents = "none";
    copy.removeAttribute("role");
    document.body.appendChild(ghost);
    copy.scrollTop = scrolled;
    const timing: KeyframeAnimationOptions = { duration: 300, easing: "cubic-bezier(0.5, 0, 0.8, 0.4)", fill: "forwards" };
    ghost.animate([{ backgroundColor: getComputedStyle(ghost).backgroundColor }, { backgroundColor: "transparent" }], timing);
    const out = copy.animate([{ transform: copy.style.transform || "none" }, { transform: "translateY(105%)" }], timing);
    out.onfinish = out.oncancel = () => ghost.remove();
  });
}

/** Ein Fenster, das von unten hochfährt (für "Aufgabe bearbeiten" usw.). Nach unten wischen schließt es. */
export function Sheet({ open, ...props }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return open ? <SheetPanel {...props} /> : null;
}

function SheetPanel({ onClose, title, children }: { onClose: () => void; title: string; children: ReactNode }) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const drag = useDragControls();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useLayoutEffect(() => {
    const overlay = overlayRef.current;
    return () => {
      if (overlay) leaveGhost(overlay);
    };
  }, []);

  return (
    <div
      ref={overlayRef}
      data-float=""
      className="fixed inset-0 z-50 m-0! flex items-end justify-center bg-stage/55 sm:items-center"
      onClick={onClose}
    >
      <m.div
        data-panel=""
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 38 }}
        drag="y"
        dragListener={false}
        dragControls={drag}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.7 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 110 || info.velocity.y > 500) onClose();
        }}
        className="max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto overscroll-contain border-t border-ink bg-canvas px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Griff + Titel: hier kann man das Fenster nach unten ziehen */}
        <div className="-mx-5 mb-5 cursor-grab touch-none px-5 pt-3 active:cursor-grabbing" onPointerDown={(e) => drag.start(e)}>
          <div className="mx-auto mb-5 h-[3px] w-9 bg-ink sm:hidden" aria-hidden="true" />
          <div className="flex items-start justify-between gap-4">
            <h2 className="pt-1 font-display text-[28px] leading-none">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Close"
              className="press -mr-3 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center text-ink"
            >
              <Icon d="M6 6l12 12M18 6L6 18" className="h-[22px] w-[22px]" />
            </button>
          </div>
        </div>
        {children}
      </m.div>
    </div>
  );
}

/** Kurze Meldung unten am Bildschirm, die nach ein paar Sekunden verschwindet. */
export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(onDone, 2800);
    return () => clearTimeout(id);
  }, [message, onDone]);
  return (
    <div
      data-float=""
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 m-0! flex justify-center overflow-hidden px-5"
      aria-live="polite"
    >
      <AnimatePresence>
        {message && (
          <m.div
            key={message}
            initial={{ y: "110%" }}
            animate={{ y: 0 }}
            exit={{ y: "110%" }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            className="w-full max-w-md border border-canvas bg-primary px-5 py-3.5 text-center text-[15px] font-medium text-on-primary"
          >
            {message}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Kästchen zum Abhaken. Beim Abhaken füllt es sich aus der Mitte schwarz, der Haken zeichnet sich,
 * ein Rahmen läuft nach außen, dazu ein kurzes "Pling" und (Android) ein kurzes Vibrieren.
 */
export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  const [pop, setPop] = useState(0); // zählt hoch bei jedem Abhaken → Bewegung startet neu
  function click() {
    if (!checked) {
      setPop((p) => p + 1);
      playTick();
      tapVibration();
    }
    onChange();
  }
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      data-ink-stop=""
      onClick={click}
      // Das unsichtbare Feld darum (after) macht das kleine Kästchen leicht zu treffen.
      className="press relative flex h-6 w-6 shrink-0 items-center justify-center border-[1.5px] border-ink text-on-leaf after:absolute after:-inset-2.5 after:content-['']"
    >
      {checked && pop > 0 && (
        <span key={pop} className="check-ring pointer-events-none absolute -inset-[1.5px] border-[1.5px] border-leaf" aria-hidden="true" />
      )}
      <span
        aria-hidden="true"
        className={`absolute -inset-[1.5px] bg-leaf transition-[clip-path] duration-300 ease-ink ${
          checked ? "[clip-path:circle(75%)]" : "[clip-path:circle(0%)]"
        }`}
      />
      <svg viewBox="0 0 24 24" className="relative h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
        <path
          d="M4.5 12.5l5 5L20 7"
          pathLength={1}
          strokeDasharray="1 1"
          className={`transition-[stroke-dashoffset,opacity] ease-out ${checked ? "delay-100 duration-300 [stroke-dashoffset:0]" : "opacity-0 duration-100 [stroke-dashoffset:1]"}`}
        />
      </svg>
    </button>
  );
}

/** Text, der sich beim Erledigen von links nach rechts durchstreicht (auch über mehrere Zeilen). */
export function Strike({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className={`strike ${on ? "text-ink-faint" : ""}`} data-on={on}>
      {children}
    </span>
  );
}

/** Ein-/Aus-Schalter: eckig, der Block gleitet hinüber und dehnt sich beim Drücken. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`group relative h-8 w-14 shrink-0 border transition-colors duration-300 disabled:opacity-50 ${checked ? "border-leaf bg-leaf" : "border-ink bg-canvas"}`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-[3px] w-6 transition-all duration-300 ease-ink group-active:w-8 ${
          checked ? "left-[calc(100%-3px)] -translate-x-full bg-on-leaf" : "left-[3px] bg-ink"
        }`}
      />
    </button>
  );
}

/** Am Computer bleibt ein offenes Schreibfeld offen, wenn man so einen Knopf drückt. */
export const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault();

/** Eins von mehreren: ein grüner Block gleitet hinter das Gewählte. "wide" = volle Breite, mit Beschriftung. */
export function Choice({
  options,
  index,
  onPick,
  faded = false,
  wide = false,
}: {
  options: { label: string; icon: ReactNode }[];
  index: number;
  onPick: (index: number, e: MouseEvent<HTMLButtonElement>) => void;
  faded?: boolean;
  wide?: boolean;
}) {
  return (
    <div className={`relative isolate bg-canvas transition-opacity ${faded ? "opacity-50" : ""} ${wide ? "border border-ink" : ""}`}>
      <InkBlock index={index} count={options.length} />
      <div className="invert-layer flex">
        {options.map((x, i) => (
          <button
            key={x.label}
            type="button"
            aria-label={x.label}
            aria-pressed={!faded && index === i}
            onMouseDown={keepFocus}
            onClick={(e) => onPick(i, e)}
            className={`press flex items-center justify-center ${wide ? "h-12 flex-1 gap-2 text-[15px] font-medium" : "h-11 w-11"}`}
          >
            {x.icon}
            {wide && x.label}
          </button>
        ))}
      </div>
      <InkBlock tint index={index} count={options.length} />
    </div>
  );
}

/** Großes einzelnes Symbol über einer Überschrift (statt Emojis). */
export function IconBadge({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-14 w-14 items-center justify-center bg-primary text-on-primary" aria-hidden="true">
      {children}
    </div>
  );
}

/** Balken-Reihe (7 Tage). Höhe 0–1; "outline" = geplant, "fill" = geschafft. */
export function Bars({
  label,
  bars,
  leaf = false,
}: {
  label: string;
  /** Grün statt Schwarz – für Erledigtes. */
  leaf?: boolean;
  bars: { key: string; top: string; bottom: string; today?: boolean; fill: number; outline?: number; hatched?: boolean }[];
}) {
  return (
    <div role="img" aria-label={label}>
      <div className="flex h-36 items-end gap-2 border-b border-ink">
        {bars.map((b, i) => (
          <div key={b.key} className="relative flex h-full flex-1 flex-col justify-end" style={{ "--i": i } as CSSProperties}>
            <span className="mb-1.5 text-center text-[13px] tabular-nums text-ink-soft">{b.top}</span>
            <div className="relative" style={{ height: `${Math.max(b.outline ?? 0, b.fill) * 78}%` }}>
              {b.outline ? <div className="grow-y absolute inset-0 border border-b-0 border-ink" /> : null}
              {b.fill > 0 && (
                <div
                  className={`grow-y absolute inset-x-0 bottom-0 ${b.hatched ? (leaf ? "hatch text-leaf" : "hatch text-ink") : leaf ? "bg-leaf" : "bg-primary"}`}
                  style={{ height: `${(b.fill / Math.max(b.outline ?? 0, b.fill)) * 100}%` }}
                />
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        {bars.map((b) => (
          <span key={b.key} className={`flex-1 text-center text-[13px] ${b.today ? "font-semibold text-ink" : "text-ink-faint"}`}>
            {b.bottom}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Icon({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

/** Pfade für die wenigen Symbole der App. */
export const icons = {
  bell: "M6 9a6 6 0 1112 0c0 5 2 6.5 2 6.5H4S6 14 6 9zM10 19a2 2 0 004 0",
  target: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01",
  mic: "M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3",
  sparkle: "M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6L12 4z",
  flame: "M12 21c3.9 0 6-2.6 6-6 0-3.6-2.6-5.7-3.6-8.5C13.5 8 12.5 9 11 9.3 11.3 7 10.6 4.8 9 3c-.3 3.4-3 5.4-3 9.6 0 4.6 2.6 8.4 6 8.4z",
  arrowRight: "M5 12h14M13 6l6 6-6 6",
  play: "M8 5.5v13l10.5-6.5z",
  timer: "M12 21a7.5 7.5 0 100-15 7.5 7.5 0 000 15zM12 9.5v4l2.5 1.5M9.5 3h5",
  tap: "M9 11.5V5.8a1.8 1.8 0 013.6 0v5l4.6 1a2.3 2.3 0 011.8 2.6l-.6 3.6A3.6 3.6 0 0114.8 21h-2.2a4 4 0 01-3-1.4L5.2 14.5a1.7 1.7 0 012.5-2.3z",
  text: "M5 7V5h14v2M12 5v14M9.5 19h5",
  pen: "M4 20l1-4.2L16.2 4.6a2.1 2.1 0 013 0l.2.2a2.1 2.1 0 010 3L8.2 19zM14 6.8l3.2 3.2",
  zoomIn: "M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.3 15.3L20 20M10.5 7.8v5.4M7.8 10.5h5.4",
  zoomOut: "M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.3 15.3L20 20M7.8 10.5h5.4",
  undo: "M8 5L4 9l4 4M4 9h10a5.5 5.5 0 010 11h-3",
  trash: "M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7",
  download: "M12 4v11M8 11l4 4 4-4M5 19.5h14",
  sun: "M12 16a4 4 0 100-8 4 4 0 000 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4",
  moon: "M20 14.2A8 8 0 019.8 4 8 8 0 1020 14.2z",
  /** Halb gefüllter Kreis = halb hell, halb dunkel. */
  auto: "M12 20a8 8 0 100-16 8 8 0 000 16zM12 4v16M13.5 4.2v15.6M15 4.6v14.8M16.5 5.4v13.2M18 6.8v10.4M19.2 8.6v6.8",
  chevronRight: "M9 6l6 6-6 6",
  calendar: "M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4.5M15.5 4v4.5",
  /** Ausatmen: für "Kopf leeren" und "Loslassen". */
  breeze: "M3 9.5h10.5a2.6 2.6 0 10-2.6-2.6M3 13.5h15a2.7 2.7 0 11-2.7 2.7M3 17.5h6.5a2 2 0 11-2 2",
  bulb: "M9.5 18h5M10.5 21h3M9.5 15.5c0-1-.5-1.7-1.2-2.4a5.6 5.6 0 117.4 0c-.7.7-1.2 1.4-1.2 2.4z",
  check: "M4.5 12.5l5 5L20 7",
  smile: "M12 21a9 9 0 100-18 9 9 0 000 18zM8 14c.9 1.4 2.3 2.2 4 2.2s3.1-.8 4-2.2M9 9.4v.8M15 9.4v.8",
  thought: "M7.6 15.5a3.8 3.8 0 01-.5-7.5 5 5 0 019.6-.6 4.1 4.1 0 01.3 8.1zM8 19.6a1.2 1.2 0 100-2.4 1.2 1.2 0 000 2.4zM5 21.6h.01",
  repeat: "M5 11V9.5A2.5 2.5 0 017.5 7H19M16 4l3 3-3 3M19 13v1.5a2.5 2.5 0 01-2.5 2.5H5M8 20l-3-3 3-3",
};
