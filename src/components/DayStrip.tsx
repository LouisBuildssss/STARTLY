"use client";
// Leiste zum Auswählen eines Tages: heute, die nächsten vier Tage und ein Kalender für alles danach.
// Ein grüner Block gleitet hinter den gewählten Tag (wie unten in der Leiste mit den Tabs).

import type { ReactNode } from "react";
import { InkBlock } from "@/components/motion";
import { Icon, icons, keepFocus } from "@/components/ui";
import { dayOfMonth, formatDayLong, monthShort, shiftDateKey, weekdayShort } from "@/lib/time";
import { t } from "@/messages/en";

const DAYS = 5;
const COUNT = DAYS + 1;

export function DayStrip({ today, value, onChange }: { today: string; value: string; onChange: (day: string) => void }) {
  const days = Array.from({ length: DAYS }, (_, i) => shiftDateKey(today, i));
  const found = days.indexOf(value);
  const later = found < 0; // liegt weiter weg → steht im Kalender-Feld
  const index = later ? DAYS : found;

  return (
    <div role="group" aria-label={t.days.label} className="relative isolate bg-canvas">
      <InkBlock index={index} count={COUNT} />
      <div className="invert-layer grid grid-cols-6">
        {days.map((day, i) => (
          <button
            key={day}
            type="button"
            aria-pressed={day === value}
            aria-label={formatDayLong(day)}
            onMouseDown={keepFocus}
            onClick={() => onChange(day)}
            className="press"
          >
            <Cell top={i === 0 ? t.days.today : weekdayShort(day)} strong={day === value}>
              {dayOfMonth(day)}
            </Cell>
          </button>
        ))}
        <div className="relative">
          {later ? (
            <Cell top={monthShort(value)} strong>
              {dayOfMonth(value)}
            </Cell>
          ) : (
            <span className="flex h-full items-center justify-center">
              <Icon d={icons.calendar} className="h-[22px] w-[22px]" />
            </span>
          )}
          {/* Unsichtbares Datumsfeld darüber: So öffnet ein Tipp den Kalender des Handys. */}
          <input
            type="date"
            aria-label={t.days.other}
            value={value}
            min={today}
            max={shiftDateKey(today, 365)}
            onChange={(e) => {
              const day = e.target.value;
              if (day >= today && day <= shiftDateKey(today, 365)) onChange(day);
            }}
            className="date-cover absolute inset-0 h-full w-full cursor-pointer text-[16px] opacity-0"
          />
        </div>
      </div>
      <InkBlock tint index={index} count={COUNT} />
    </div>
  );
}

function Cell({ top, strong = false, children }: { top: string; strong?: boolean; children: ReactNode }) {
  return (
    <span className="flex h-[60px] flex-col items-center justify-center">
      <span className={`text-[15px] leading-[20px] ${strong ? "" : "opacity-65"}`}>{top}</span>
      <span className="font-display text-[21px] leading-[24px] tabular-nums">{children}</span>
    </span>
  );
}
