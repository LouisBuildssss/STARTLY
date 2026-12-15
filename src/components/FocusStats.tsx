// Karte auf "Progress": wie lange man fokussiert war (Timer und Zähler) –
// heute groß, die letzten 7 Tage als Balken, darunter die heutigen Aufgaben.

import { Card } from "@/components/ui";
import { formatDuration, weekdayShort } from "@/lib/time";
import type { FocusEntry } from "@/lib/types";
import { t } from "@/messages/en";

/** Kurze Zahl über dem Balken: "45m", "1.5h". */
function short(secs: number): string {
  if (secs < 30) return "";
  if (secs < 3600) return `${Math.max(1, Math.round(secs / 60))}m`;
  return `${Number((secs / 3600).toFixed(1))}h`;
}

export function FocusStats({ entries, days }: { entries: FocusEntry[]; days: string[] }) {
  const r = t.review;
  const today = days[days.length - 1];
  const perDay = days.map((key) => ({ key, secs: entries.filter((e) => e.day === key).reduce((sum, e) => sum + e.secs, 0) }));
  const week = perDay.reduce((sum, d) => sum + d.secs, 0);
  const max = Math.max(1, ...perDay.map((d) => d.secs));

  // Mehrere Anläufe an derselben Aufgabe zusammenzählen.
  const byTask = new Map<string, FocusEntry>();
  for (const e of entries) {
    if (e.day !== today) continue;
    const old = byTask.get(e.taskId);
    byTask.set(e.taskId, old ? { ...e, secs: old.secs + e.secs, count: old.count + e.count } : e);
  }

  return (
    <Card>
      <h2 className="font-display text-[26px] leading-none">{r.focusTitle}</h2>
      {entries.length === 0 ? (
        <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">{r.focusEmpty}</p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            {[
              [r.focusToday, perDay[perDay.length - 1]?.secs ?? 0],
              [r.focusWeek, week],
            ].map(([label, secs]) => (
              <div key={label}>
                <dt className="text-[13px] font-medium text-ink-faint">{label}</dt>
                <dd className="mt-1 font-display text-[30px] leading-none">{formatDuration(Number(secs))}</dd>
              </div>
            ))}
          </dl>

          <div
            className="mt-6 flex items-end justify-between gap-2.5"
            role="img"
            aria-label={`${r.focusWeek}: ${perDay.map((d) => `${weekdayShort(d.key)} ${formatDuration(d.secs)}`).join(", ")}`}
          >
            {perDay.map((d) => (
              <div key={d.key} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="h-4 text-[11px] tabular-nums text-ink-faint">{short(d.secs)}</span>
                <div className="relative h-20 w-full overflow-hidden rounded-full bg-subtle">
                  {d.secs > 0 && (
                    <div className="absolute bottom-0 w-full rounded-full bg-accent" style={{ height: `${Math.max(12, (d.secs / max) * 100)}%` }} />
                  )}
                </div>
                <span className={`text-[11px] ${d.key === today ? "font-medium text-ink" : "text-ink-faint"}`}>{weekdayShort(d.key)}</span>
              </div>
            ))}
          </div>

          {byTask.size > 0 && (
            <ul className="mt-5 divide-y divide-line-soft border-t border-line-soft">
              {[...byTask.values()].map((e) => (
                <li key={e.taskId} className="flex items-baseline justify-between gap-4 py-2.5 last:pb-0">
                  <span className="min-w-0 font-display text-[18px] leading-6 [overflow-wrap:anywhere]">{e.title}</span>
                  <span className="shrink-0 text-[13px] tabular-nums text-ink-soft">
                    {e.type === "count" ? `${e.count}× · ` : ""}
                    {formatDuration(e.secs)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
