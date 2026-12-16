"use client";
// Auswahl "Timer" (Dauer in Minuten) oder "Counter" (Anzahl, z. B. 30 Liegestütze) für eine Aufgabe.
// Noch einmal auf den ausgewählten Knopf tippen = wieder ohne.

import { useState } from "react";
import { m } from "@/components/motion";
import { Icon, icons } from "@/components/ui";
import type { Target } from "@/lib/types";
import { t } from "@/messages/en";

const START = { time: 25, count: 20 };
const MAX = { time: 600, count: 1000 };
const STEP = 5;

const options = [
  { type: "time", label: t.target.timer, icon: icons.timer },
  { type: "count", label: t.target.counter, icon: icons.tap },
] as const;

export function TargetPicker({ value, onChange }: { value: Target | null; onChange: (target: Target | null) => void }) {
  // Während man tippt, darf das Feld kurz leer sein.
  const [draft, setDraft] = useState<string | null>(null);

  function setAmount(type: Target["type"], amount: number) {
    onChange({ type, amount: Math.min(Math.max(Math.round(amount), 1), MAX[type]) });
  }

  const stepButton = "press flex h-10 w-10 items-center justify-center bg-canvas text-ink";

  return (
    <div role="group" aria-label={t.target.label} className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
      {options.map((o) => {
        const active = value?.type === o.type;
        return (
          <button
            key={o.type}
            type="button"
            aria-pressed={active}
            onClick={() => {
              setDraft(null);
              onChange(active ? null : { type: o.type, amount: START[o.type] });
            }}
            data-ink=""
            className={`press flex h-10 items-center gap-1.5 border pl-2.5 pr-3.5 text-[13px] font-medium ${
              active ? "border-leaf bg-leaf text-on-leaf" : "border-ink bg-canvas text-ink"
            }`}
          >
            <Icon d={o.icon} className="h-4 w-4" />
            {o.label}
          </button>
        );
      })}
      {value && (
        <m.div
          initial={{ x: 24, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
          className="ml-auto flex items-center"
        >
          <button
            type="button"
            data-ink=""
            aria-label={t.target.less}
            onClick={() => setAmount(value.type, value.amount <= STEP ? value.amount - 1 : Math.ceil(value.amount / STEP) * STEP - STEP)}
            className={stepButton}
          >
            <Icon d="M6 12h12" className="h-4 w-4" />
          </button>
          <label className="flex items-baseline gap-1 tabular-nums">
            <input
              type="text"
              inputMode="numeric"
              aria-label={value.type === "time" ? t.target.minutesLabel : t.target.countLabel}
              value={draft ?? value.amount}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                setDraft(digits);
                if (Number(digits) > 0) setAmount(value.type, Number(digits));
              }}
              onBlur={() => setDraft(null)}
              onFocus={(e) => e.target.select()}
              style={{ width: `${Math.max(2, String(draft ?? value.amount).length)}ch` }}
              className="bg-transparent text-right font-display text-[22px] text-ink outline-none"
            />
            <span className="text-[13px] text-ink-soft">{value.type === "time" ? t.target.minutesUnit : t.target.countUnit}</span>
          </label>
          <button
            type="button"
            data-ink=""
            aria-label={t.target.more}
            onClick={() => setAmount(value.type, value.amount < STEP ? value.amount + 1 : Math.floor(value.amount / STEP) * STEP + STEP)}
            className={stepButton}
          >
            <Icon d="M12 6v12M6 12h12" className="h-4 w-4" />
          </button>
        </m.div>
      )}
    </div>
  );
}
