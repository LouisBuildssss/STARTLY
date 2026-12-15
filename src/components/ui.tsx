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
  type InputHTMLAttributes,
  type ReactNode,
  type RefObject,
  type TextareaHTMLAttributes,
} from "react";
import { playTick, tapVibration } from "@/lib/alarmSound";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover disabled:opacity-40",
  secondary: "bg-subtle text-ink hover:bg-line disabled:opacity-50",
  ghost: "text-ink-soft hover:text-ink hover:bg-subtle disabled:opacity-50",
  danger: "bg-danger text-card hover:opacity-90 disabled:opacity-40",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-[13px]",
  md: "h-11 px-5 text-[15px]",
  lg: "h-14 px-6 text-base",
  /** Runder Knopf nur mit Symbol (z. B. "+"). */
  icon: "h-11 w-11 shrink-0",
};

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-medium tracking-[-0.01em] transition-colors duration-150 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...props} />;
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
    <Link href={href} className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}>
      {children}
    </Link>
  );
}

/** Grundstil für Eingabefelder – ohne Größe, Abstand und Hintergrund (die setzt man je nach Ort dazu). */
const inputFrame = "rounded-2xl border border-line text-ink placeholder:text-ink-faint outline-none transition-colors focus:border-ink";
export const inputBase = `${inputFrame} text-[15px]`;

/** Eingabefeld für Aufgaben-Titel – gleiche edle Schrift wie in der Aufgaben-Tabelle. */
export const taskInputBase = `${inputFrame} font-display text-[19px] placeholder:italic`;

/** Normales, volle Breite einnehmendes Eingabefeld. */
export const inputClass = `${inputBase} h-12 w-full bg-card px-4`;

export function Field({
  label,
  hint,
  error,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string | null }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">{label}</span>
      <input className={inputClass} {...props} />
      {error ? (
        <span className="mt-1.5 block text-[13px] text-danger">{error}</span>
      ) : hint ? (
        <span className="mt-1.5 block text-[13px] text-ink-faint">{hint}</span>
      ) : null}
    </label>
  );
}

/**
 * Textfeld, das mit dem Text nach unten wächst – damit man lange Aufgaben ganz sieht.
 * Enter macht keine neue Zeile, sondern ruft onEnter auf (z. B. Speichern).
 * Grundgröße wie ein normales Feld (h-11): eine Zeile mit py-[10px] + leading-[22px] + Rand.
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
      className={`block resize-none overflow-hidden py-[10px] leading-[22px] ${value ? "" : "whitespace-nowrap"} ${className}`}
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
      <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl border border-line bg-card p-5 ${className}`}>{children}</section>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center justify-between px-1">
      <h2 className="text-[13px] font-medium text-ink-soft">{children}</h2>
      {right}
    </div>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-2xl bg-danger-tint px-4 py-3 text-[14px] text-danger">
      {children}
    </p>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-tint px-4 py-3 text-[14px] leading-relaxed text-ink">{children}</p>;
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-[14px] text-ink-soft" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-ink" />
      {label ? <span>{label}</span> : null}
    </div>
  );
}

/** Große Überschrift in der eleganten Serifenschrift. */
export function Display({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <h1 className={`font-display text-[44px] font-normal leading-[0.95] tracking-[-0.01em] ${className}`}>{children}</h1>;
}

export function PageHeader({ title, back, right }: { title: string; back?: string; right?: ReactNode }) {
  return (
    <header className="mb-6">
      {back ? (
        <Link
          href={back}
          aria-label="Back"
          className="-ml-2 mb-3 inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-subtle hover:text-ink"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </Link>
      ) : null}
      <div className="flex items-end justify-between gap-3">
        <Display>{title}</Display>
        {right}
      </div>
    </header>
  );
}

/** Ein Fenster, das von unten hochfährt (für "Aufgabe bearbeiten" usw.). */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 backdrop-blur-[2px] sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[28px] border border-line bg-card p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto -mt-2 mb-4 h-1 w-10 rounded-full bg-line sm:hidden" aria-hidden="true" />
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-display text-[28px] leading-none">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-subtle hover:text-ink"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {children}
      </div>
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
  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center px-6">
      <div className="rounded-full bg-primary px-5 py-2.5 text-[14px] font-medium text-on-primary">{message}</div>
    </div>
  );
}

/**
 * Runder Haken zum Abhaken. Beim Abhaken: Haken zeichnet sich selbst, ein goldener Ring
 * pulsiert nach außen, dazu ein kurzes "Pling" und (Android) ein kurzes Vibrieren.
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
      onClick={click}
      className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors ${
        checked ? "border-accent bg-accent text-on-accent" : "border-ink-faint hover:border-ink"
      } ${checked && pop > 0 ? "check-pop" : ""}`}
    >
      {checked && pop > 0 && (
        <span key={pop} className="check-ring pointer-events-none absolute -inset-[1.5px] rounded-full border-2 border-accent" aria-hidden="true" />
      )}
      {checked ? (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path key={pop} d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} className={pop > 0 ? "check-draw" : undefined} />
        </svg>
      ) : null}
    </button>
  );
}

/** Ein-/Aus-Schalter (wie in den iPhone-Einstellungen). */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-accent" : "bg-line"}`}
    >
      <span
        className={`inline-block h-6 w-6 rounded-full bg-card shadow-sm transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`}
        aria-hidden="true"
      />
    </button>
  );
}

/** Kleines rundes Symbol-Feld (statt Emojis). */
export function IconBadge({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-card text-ink" aria-hidden="true">
      {children}
    </div>
  );
}

export function Icon({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
  eraser: "M8.5 19.5l-4-4a1.6 1.6 0 010-2.2l8.3-8.3a1.6 1.6 0 012.2 0l4.5 4.5a1.6 1.6 0 010 2.2l-7.8 7.8zM9 8.8l6.7 6.7M8.5 19.5H20",
  undo: "M8 5L4 9l4 4M4 9h10a5.5 5.5 0 010 11h-3",
  trash: "M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7",
  download: "M12 4v11M8 11l4 4 4-4M5 19.5h14",
};
