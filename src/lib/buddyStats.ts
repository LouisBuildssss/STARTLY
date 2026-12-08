// Der Buddy wächst mit den erledigten Aufgaben. Welche Art Aufgabe es war, erkennt
// Laurive an Wörtern im Titel (deutsch + englisch), z. B. "Gym" → Kraft, "Bibel" → Glaube,
// "Hausaufgaben" → Wissen. Das passiert nur hier auf dem Gerät – es wird nichts
// zusätzlich gespeichert (wichtig, weil Glaube eine besonders geschützte Angabe ist).

import { createClient } from "@/lib/supabase/client";

export type Trait = "strength" | "faith" | "mind";
export const TRAITS: Trait[] = ["strength", "faith", "mind"];

// Reihenfolge = Vorrang: "Bibel lesen" zählt als Glaube, nicht als Lesen.
const PATTERNS: [Trait, RegExp][] = [
  [
    "faith",
    /bibel|bible|\bbet(e|en)\b|gebet|\bpray|kirche|church|gottesdienst|andacht|devotion|jesus|\bgott\b|\bgod\b|worship|lobpreis|psalm|predigt|sermon|konfi|stille zeit|quiet time|jugendkreis|gemeinde/i,
  ],
  [
    "strength",
    /sport|\bgym|fitness|training|trainier|workout|\brun\b|running|\blauf|joggen|jogging|liegest|push-?ups?|sit-?ups?|klimmz|pull-?ups?|squat|kniebeuge|plank|fu(ß|ss)ball|football|soccer|basketball|tennis|handball|volleyball|hockey|schwimm|\bswim|radfahren|rad fahren|cycling|\bbike|yoga|stretch|dehnen|kraft|hantel|boxen|boxing|kampfsport|karate|judo|\btanz|\bdance|wandern|\bhike|cardio|bauchmuskel|muskel/i,
  ],
  [
    "mind",
    /lesen|\bread|\bbuch|\bb(ü|u)cher|\bbook|schule|school|hausaufgab|hausi\b|homework|lernen|\blearn|study|studier|mathe|\bmath|vokabel|vocab|englisch|english|deutsch|franz(ö|o)sisch|french|spanisch|spanish|latein|latin|physik|physics|chemie|chemistry|\bbio\b|biologie|biology|geschichte|history|erdkunde|geograph|informatik|programmier|coding|\btest|klausur|\bexam|referat|pr(ä|a)sentation|presentation|essay|aufsatz|\bkurs|course|sprache|language|duolingo|podcast|nachhilfe|tutor|(?:^|\s)(?:ü|u)ben\b|(ü|u)bung/i,
  ],
];

/** Welche Art Aufgabe? (null = keine erkannt – zählt trotzdem bei "insgesamt") */
export function traitOf(title: string): Trait | null {
  for (const [trait, pattern] of PATTERNS) if (pattern.test(title)) return trait;
  return null;
}

/** Ab so vielen erledigten Aufgaben einer Art steigt die Stufe (0–4). */
export const LEVEL_STEPS = [0, 3, 10, 25, 50];
export const MAX_LEVEL = LEVEL_STEPS.length - 1;

export function levelFor(count: number): number {
  let level = 0;
  LEVEL_STEPS.forEach((step, i) => {
    if (count >= step) level = i;
  });
  return level;
}

/** Wie viele fehlen noch bis zur nächsten Stufe? (null = höchste Stufe erreicht) */
export function missingForNext(count: number): number | null {
  const level = levelFor(count);
  return level >= MAX_LEVEL ? null : LEVEL_STEPS[level + 1] - count;
}

export type BuddyStats = {
  counts: Record<Trait, number>;
  levels: Record<Trait, number>;
  total: number;
};

export function computeBuddyStats(titles: string[]): BuddyStats {
  const counts: Record<Trait, number> = { strength: 0, faith: 0, mind: 0 };
  for (const title of titles) {
    const trait = traitOf(title);
    if (trait) counts[trait]++;
  }
  return {
    counts,
    levels: { strength: levelFor(counts.strength), faith: levelFor(counts.faith), mind: levelFor(counts.mind) },
    total: titles.length,
  };
}

/** Titel aller erledigten Aufgaben (die neuesten 1000 – das reicht für alle Stufen). */
export async function fetchBuddyStats(): Promise<BuddyStats> {
  const { data, error } = await createClient()
    .from("tasks")
    .select("title")
    .eq("status", "done")
    .order("done_at", { ascending: false })
    .limit(1000);
  if (error) throw error;
  return computeBuddyStats((data ?? []).map((row) => row.title as string));
}
