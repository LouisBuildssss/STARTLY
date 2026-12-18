"use client";
// Ziel-Kette in der Oberfläche:
// GoalLine  = kleine Zeile unter einer Aufgabe: wofür sie ist ("◎ Post 3 reels → 500 followers").
// GoalPicker = Knopf "Goal" beim Eintragen; darunter liegt eine unsichtbare Auswahl,
//              damit das Handy seine eigene Liste öffnet (auf dem iPhone das Rad).

import { Icon, icons } from "@/components/ui";
import { chainText } from "@/lib/goalChain";
import type { Goal } from "@/lib/types";
import { t } from "@/messages/en";

/**
 * lead = sichtbarer Text davor (z. B. "Counts towards:"); ohne lead liest nur der Vorleser "For:" vor.
 * Ohne lead ist es die Zeile unter einer Aufgabe – dann kurz (gewähltes Ziel → großes Ziel).
 */
export function GoalLine({
  chain,
  faint = false,
  lead,
  className = "",
}: {
  chain: Goal[];
  faint?: boolean;
  lead?: string;
  className?: string;
}) {
  if (chain.length === 0) return null;
  return (
    <p className={`flex items-start gap-1.5 text-[14px] leading-[19px] ${faint ? "text-ink-faint" : "text-ink-soft"} ${className}`}>
      <Icon d={icons.target} className="mt-[2px] h-[15px] w-[15px] shrink-0" />
      <span className="line-clamp-2 [overflow-wrap:anywhere]">
        {lead ? `${lead} ` : <span className="sr-only">{t.chain.for}: </span>}
        {chainText(chain, !lead)}
      </span>
    </p>
  );
}

/** Text in der Auswahl: Monats- und Jahresziel bekommen dazu, wofür sie gelten. */
export function goalOptionLabel(goal: Goal): string {
  return t.chain.option(goal.title, goal.level);
}

export function GoalPicker({ value, options, onChange }: { value: string; options: Goal[]; onChange: (id: string) => void }) {
  const chosen = options.find((g) => g.id === value);
  return (
    <label
      data-ink=""
      className={`press relative flex h-10 max-w-full items-center gap-1.5 border pl-2.5 pr-3.5 text-[15px] font-medium ${
        chosen ? "border-leaf bg-leaf text-on-leaf" : "border-ink bg-canvas text-ink"
      }`}
    >
      <Icon d={icons.target} className="h-4 w-4 shrink-0" />
      <span className="truncate">{chosen ? chosen.title : t.chain.pick}</span>
      {/* 16px, sonst vergrößert das iPhone beim Antippen die ganze Seite */}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={t.chain.label}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none text-[16px] opacity-0"
      >
        <option value="">{t.today.noGoal}</option>
        {options.map((g) => (
          <option key={g.id} value={g.id}>
            {goalOptionLabel(g)}
          </option>
        ))}
      </select>
    </label>
  );
}
