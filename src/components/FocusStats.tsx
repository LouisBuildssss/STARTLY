// Bereich auf "Progress": wie lange man fokussiert war (Timer und Zähler) –
// heute groß, die letzten 7 Tage als Balken, darunter die heutigen Aufgaben.

import { CountUp } from "@/components/motion";
import { Bars, Section } from "@/components/ui";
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
    <Section title={r.focusTitle}>
      {entries.length === 0 ? (
        <p className="text-[14px] leading-relaxed text-ink-soft">{r.focusEmpty}</p>
      ) : (
        <>
          <dl className="grid grid-cols-2">
            <div>
              <dt className="text-[13px] text-ink-soft">{r.focusToday}</dt>
              <dd className="mt-1 whitespace-nowrap font-display text-[38px] leading-none tabular-nums">
                <CountUp value={perDay[perDay.length - 1]?.secs ?? 0} format={formatDuration} />
              </dd>
            </div>
            <div className="border-l border-line pl-5">
              <dt className="text-[13px] text-ink-soft">{r.focusWeek}</dt>
              <dd className="mt-1 whitespace-nowrap font-display text-[38px] leading-none tabular-nums">
                <CountUp value={week} format={formatDuration} />
              </dd>
            </div>
          </dl>

          <div className="mt-6">
            <Bars
              label={`${r.focusWeek}: ${perDay.map((d) => `${weekdayShort(d.key)} ${formatDuration(d.secs)}`).join(", ")}`}
              bars={perDay.map((d) => ({
                key: d.key,
                top: short(d.secs),
                bottom: weekdayShort(d.key),
                today: d.key === today,
                fill: d.secs > 0 ? Math.max(0.04, d.secs / max) : 0,
              }))}
            />
          </div>

          {byTask.size > 0 && (
            <ul className="mt-5 divide-y divide-line-soft">
              {[...byTask.values()].map((e) => (
                <li key={e.taskId} className="flex items-baseline justify-between gap-4 py-2.5 last:pb-0">
                  <span className="min-w-0 font-display text-[21px] leading-[26px] [overflow-wrap:anywhere]">{e.title}</span>
                  <span className="shrink-0 text-[13px] tabular-nums text-ink-soft">
                    {e.type === "count" ? `${e.count}×, ` : ""}
                    {formatDuration(e.secs)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Section>
  );
}
