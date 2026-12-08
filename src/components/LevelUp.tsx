"use client";
// Level-Up-Moment: Wenn der Buddy eine neue Stufe erreicht, erscheint ein Vollbild.
// Der alte Buddy verwandelt sich mit Lichtschein in den neuen, dazu Funken und eine
// kleine Fanfare. Welche Stufen man schon gesehen hat, merkt sich das Handy
// (localStorage), damit jedes Level-Up nur einmal gefeiert wird.

import { useEffect, useState } from "react";
import { BuddyAvatar } from "@/components/BuddyAvatar";
import { Button } from "@/components/ui";
import { playLevelUp } from "@/lib/alarmSound";
import { TRAITS, type BuddyStats, type Trait } from "@/lib/buddyStats";
import { t } from "@/messages/en";

type Levels = Record<Trait, number>;
export type LevelUpEvent = { trait: Trait; level: number; before: Levels; after: Levels };

const storageKey = (userId: string) => `laurive:buddy-levels:${userId}`;

/**
 * Vergleicht die neuen Stufen mit den zuletzt gesehenen. Gibt ein Level-Up zurück
 * (oder null) und merkt sich die neuen Stufen. Beim allerersten Mal wird nur gemerkt.
 */
export function detectLevelUp(userId: string, stats: BuddyStats): LevelUpEvent | null {
  if (typeof window === "undefined") return null;
  const after = stats.levels;
  let before: Levels | null = null;
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (raw) before = JSON.parse(raw) as Levels;
    window.localStorage.setItem(storageKey(userId), JSON.stringify(after));
  } catch {
    return null;
  }
  if (!before) return null;
  const gained = TRAITS.filter((trait) => after[trait] > (before[trait] ?? 0));
  if (gained.length === 0) return null;
  const trait = gained[0];
  return { trait, level: after[trait], before, after };
}

export function LevelUpOverlay({ event, onClose }: { event: LevelUpEvent; onClose: () => void }) {
  const b = t.buddy;
  const [cheer, setCheer] = useState(0);

  // Im Moment der Verwandlung: Fanfare und Funken.
  useEffect(() => {
    const sound = window.setTimeout(playLevelUp, 850);
    const jump = window.setTimeout(() => setCheer(1), 1300);
    return () => {
      window.clearTimeout(sound);
      window.clearTimeout(jump);
    };
  }, []);

  const name = b.traits[event.trait].name;
  const unlock = b.levelUp.unlocks[event.trait][event.level];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="levelup-title"
      className="levelup-in fixed inset-0 z-[55] flex flex-col items-center justify-center overflow-hidden bg-canvas px-6 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-center"
    >
      <p className="levelup-text text-[13px] font-semibold uppercase tracking-[0.28em] text-accent-ink">{b.levelUp.label}</p>

      <div className="relative mt-4 h-[300px] w-[300px]">
        <div className="levelup-rays absolute inset-0 rounded-full" aria-hidden="true" />
        <div className="levelup-glow absolute inset-6 rounded-full" aria-hidden="true" />
        <div className="levelup-old absolute inset-x-0 bottom-0 flex justify-center text-primary" aria-hidden="true">
          <BuddyAvatar levels={event.before} className="h-[260px] w-[236px]" />
        </div>
        <div className="levelup-new absolute inset-x-0 bottom-0 flex justify-center text-primary">
          <BuddyAvatar
            levels={event.after}
            cheer={cheer}
            title={b.label(event.after.strength, event.after.faith, event.after.mind)}
            className="h-[260px] w-[236px]"
          />
        </div>
      </div>

      <div className="levelup-text mt-4 space-y-2">
        <h2 id="levelup-title" className="font-display text-[44px] font-normal leading-none tracking-[-0.01em]">
          {b.levelUp.title(name, event.level)}
        </h2>
        {unlock && <p className="text-[15px] text-ink-soft">{b.levelUp.newLook(unlock)}</p>}
      </div>

      <Button size="lg" className="levelup-button mt-8 w-full max-w-xs" onClick={onClose}>
        {b.levelUp.close}
      </Button>
    </div>
  );
}
