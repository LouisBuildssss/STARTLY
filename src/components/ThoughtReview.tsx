"use client";
// Schritt im Sonntagsrückblick (/week): die offenen Gedanken der letzten 7 Tage – am Sonntag also genau
// die Woche von Montag bis heute. Gibt es keine offenen, erscheint der Schritt gar nicht.

import { useState } from "react";
import { useSession } from "@/components/AppShell";
import { AnimatePresence, Unfold, m } from "@/components/motion";
import { Button, ErrorText, Section } from "@/components/ui";
import { closeThought, isOpen, keepThought, thoughtTime, useThoughts, type OpenStatus, type Thought } from "@/lib/thoughts";
import { dateKey, shiftDateKey, todayKey } from "@/lib/time";
import { t } from "@/messages/en";

export function ThoughtReview({ canAddGoal, onMakeGoal }: { canAddGoal: boolean; onMakeGoal: (title: string) => Promise<void> }) {
  const { userId, profile } = useSession();
  const tz = profile.timezone;
  const thoughts = useThoughts(userId);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const today = todayKey(tz);
  const from = shiftDateKey(today, -6);
  const week = thoughts.filter((x) => dateKey(x.at, tz) >= from);
  const open = week.filter((x) => isOpen(x) && !(x.kept && x.kept >= from));

  async function makeGoal(x: Thought) {
    setBusy(true);
    setFailed(false);
    try {
      await onMakeGoal(x.text);
      closeThought(userId, x.id, "goal");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Unfold open={open.length > 0}>
      <Section title={t.thoughts.week(week.length)}>
        {failed && <ErrorText>{t.common.error}</ErrorText>}
        <ul>
          <AnimatePresence initial={false}>
            {open.map((x) => (
              <m.li
                key={x.id}
                layout="position"
                exit={{ height: 0, opacity: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 38 }}
                className="overflow-hidden"
              >
                <div className="pb-7">
                  <p className="font-display text-[21px] leading-[26px] [overflow-wrap:anywhere]">{x.text}</p>
                  <p className="mt-1 text-[15px] text-ink-faint">
                    {t.thoughts.status[x.status as OpenStatus]} · {thoughtTime(x, tz)}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <Button variant="secondary" className="flex-1 px-2!" onClick={() => keepThought(userId, x.id, today)}>
                      {t.thoughts.keep}
                    </Button>
                    <Button
                      variant="secondary"
                      className="flex-[1.7] whitespace-nowrap px-2!"
                      disabled={busy || !canAddGoal}
                      onClick={() => makeGoal(x)}
                    >
                      {t.thoughts.makeGoal}
                    </Button>
                    <Button
                      variant="secondary"
                      className="flex-[1.1] whitespace-nowrap px-2!"
                      onClick={() => closeThought(userId, x.id, "done")}
                    >
                      {t.thoughts.tickOff}
                    </Button>
                  </div>
                </div>
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
        {!canAddGoal && <p className="text-[15px] text-ink-faint">{t.goals.maxWeek}</p>}
      </Section>
    </Unfold>
  );
}
