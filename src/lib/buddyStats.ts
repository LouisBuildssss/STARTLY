// Der Buddy wächst mit den erledigten Aufgaben. Welche Art Aufgabe es war, erkennt
// Laurive an Wörtern im Titel (deutsch + englisch), z. B. "Gym" → Kraft, "Bibel" → Glaube,
// "Hausaufgaben" → Wissen. Das passiert nur hier auf dem Gerät – es wird nichts
// zusätzlich gespeichert (wichtig, weil Glaube eine besonders geschützte Angabe ist).
// Absichtlich ohne Imports, damit man die Erkennung direkt mit Node testen kann
// (Laden aus der Datenbank: fetchBuddyStats in data.ts).

export type Trait = "strength" | "faith" | "mind";
export const TRAITS: Trait[] = ["strength", "faith", "mind"];

// Reihenfolge = Vorrang: "Bibel lesen" zählt als Glaube, nicht als Lesen.
// Ganz hinten "schwache" Sport-Wörter: "Training" allein ist Sport,
// "Vokabeltraining" aber Wissen (weil "Vokabel" vorher schon passt).
const PATTERNS: [Trait, RegExp][] = [
  [
    "faith",
    /bibel|bible|testament|\bbet(e|en)\b|gebet|\bpray|kirche|church|gottesdienst|andacht|devotion|jesus|\bgott\b|\bgod\b|worship|lobpreis|psalm|predigt|sermon|konfi\b|konfirm|firmung|stille zeit|quiet time|jugendkreis|hauskreis|bibelkreis|jungschar|gemeinde|rosenkranz/i,
  ],
  [
    "strength",
    /(?<!tran|pas)sport|\bgym(?!nas)|fitness|workout|work out|ausdauer|cardio|\bhiit\b|crossfit|\bruns?\b|running|\blauf|\bjogg|sprint|marathon|triathlon|leichtathletik|athletics|seil ?spring|spring ?seil|jump ?rop|skipping|hampelm|jumping ?jacks?|burpee|liegest|push-?ups?|sit-?ups?|crunches|klimmz|pull-?ups?|squat|kniebeuge|ausfallschritt|lunges?\b|plank|\bdips\b|bankdr|bench ?press|deadlift|kreuzheben|\bcurls?\b|hantel|dumbbell|kettlebell|gewichte|weights|\blift(ing)?\b|\bkraft|muskel|\babs\b|fu(ß|ss)ball|football|soccer|\bkicken|basketball|tennis|badminton|ping ?pong|handball|volleyball|hockey|baseball|rugby|\bgolf|schwimm|\bswim|radfahren|rad fahren|fahrrad|cycling|\bbike|\bbiking|rudern|rowing|klettern|bouldern|climb|skate|\bski\b|skifahr|skiing|snowboard|surfen|\bsurf\b|\breiten\b|riding|turnen|gymnastik|trampolin|yoga|pilates|stretch|dehnen|\bboxen|boxing|kickbox|kampfsport|martial arts|karate|judo|taekwondo|\bringen\b|wrestling|fechten|fencing|\btanz|\bdanc|wandern|\bhik(e|ing)|spazier|\bwalk/i,
  ],
  [
    "mind",
    /lesen|\bread|\bbuch\b|\bb(ü|u)cher|\bbooks?\b|zeitung|newspaper|schule|school|hausaufgab|hausi\b|homework|\blern|\blearn|study|studier|\buni\b|vorlesung|lecture|seminar|mathe|\bmath|vokabel|vocab|karteikart|flashcard|\banki\b|englisch|english|deutsch|franz(ö|o)sisch|french|spanisch|spanish|latein|latin|italienisch|italian|physik|physics|chemie|chemistry|\bbio\b|biologie|biology|geschichte|history|erdkunde|geograph|politik|wirtschaft|informatik|programmier|coding|\bcode\b|\btest|klausur|\bexam|abitur|\babi\b|referat|pr(ä|a)sentation|presentation|essay|aufsatz|hausarbeit|facharbeit|\bkurs|course|sprache|language|duolingo|podcast|nachhilfe|tutor|klavier|piano|gitarre|guitar|geige|violin|instrument|schach|chess|(?:^|\s)(?:ü|u)ben\b|(ü|u)bung/i,
  ],
  ["strength", /training|trainier/i],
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
