// Aus einem gesprochenen (oder diktierten) Satz eine Aufgabe machen:
//   "Erinnere mich heute um halb fünf an Mathe"  →  Titel "Mathe", 16:30
//   "Remind me to call grandma at 6pm"            →  "Call grandma", 18:00
//   "Morgen um 7 joggen"                          →  "Joggen", 07:00, für morgen
// Versteht Deutsch und Englisch. Reine Funktionen ohne Browser-Zugriff (gut testbar).

export type SpokenTask = {
  title: string;
  /** "HH:MM" oder null, wenn keine Uhrzeit genannt wurde */
  time: string | null;
  tomorrow: boolean;
};

type Part = "morning" | "noon" | "afternoon" | "evening" | "night";

// Wortgrenzen, die auch mit Umlauten funktionieren (\b kennt nur a–z)
const B = "(?<![\\p{L}\\d])";
const E = "(?![\\p{L}\\d])";

const WORDS: Record<string, number> = {
  ein: 1, eins: 1, eine: 1, einer: 1, einem: 1, einen: 1, one: 1, a: 1, an: 1,
  zwei: 2, two: 2, drei: 3, three: 3, vier: 4, four: 4, fünf: 5, five: 5,
  sechs: 6, six: 6, sieben: 7, seven: 7, acht: 8, eight: 8, neun: 9, nine: 9,
  zehn: 10, ten: 10, elf: 11, eleven: 11, zwölf: 12, twelve: 12,
  fünfzehn: 15, fifteen: 15, zwanzig: 20, twenty: 20, dreißig: 30, thirty: 30,
  vierzig: 40, forty: 40, fünfundvierzig: 45, fünfzig: 50, fifty: 50,
};
const HOUR_WORDS = ["eins", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf",
  "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const AMOUNT_WORDS = Object.keys(WORDS).sort((x, y) => y.length - x.length);

const H = `(\\d{1,2}|${HOUR_WORDS.join("|")})`;
const PREFIX = `(?:${B}(?:so\\s+)?(?:um|gegen|ab|bis|at|by|around)\\s+)?`;
const AMPM = "\\s*(a\\.?\\s?m\\.?|p\\.?\\s?m\\.?)(?![\\p{L}])";

function num(s: string): number {
  return /^\d+$/.test(s) ? Number(s) : (WORDS[s.toLowerCase()] ?? NaN);
}

function re(source: string) {
  return new RegExp(source, "iu");
}

type Found = { start: number; end: number; h: number; m: number; explicit: boolean; ampm?: "am" | "pm"; relative?: number };

/** Alle Arten, eine Uhrzeit zu sagen – in dieser Reihenfolge geprüft. */
function timePatterns(lang: string): { rx: RegExp; read: (m: RegExpMatchArray) => Omit<Found, "start" | "end"> | null }[] {
  const ampm = (s: string | undefined): "am" | "pm" | undefined => {
    if (!s) return undefined;
    const pm = s.toLowerCase().startsWith("p");
    // Auf Deutsch heißt "am" meist "am Abend" – dort zählt nur "a.m." als Vormittag.
    if (!pm && lang.startsWith("de") && !s.includes(".")) return undefined;
    return pm ? "pm" : "am";
  };
  const amount = `(\\d{1,3}|${AMOUNT_WORDS.join("|")})`;
  return [
    // in 20 Minuten / in einer Stunde / in 2 hours
    {
      rx: re(`${B}in\\s+${amount}\\s*(minuten|minute|min|minutes|stunden|stunde|std|hours|hour)${E}`),
      read: (m) => {
        const n = num(m[1]);
        if (!Number.isFinite(n)) return null;
        return { h: 0, m: 0, explicit: true, relative: /^(st|h)/i.test(m[2]) ? n * 60 : n };
      },
    },
    // in einer halben Stunde / in half an hour / in einer Viertelstunde
    {
      rx: re(`${B}in\\s+(?:(?:einer\\s+)?(halben)\\s+stunde|(half)\\s+an\\s+hour|(?:einer\\s+)?(viertelstunde)|a\\s+(quarter)\\s+of\\s+an\\s+hour)${E}`),
      read: (m) => ({ h: 0, m: 0, explicit: true, relative: m[1] || m[2] ? 30 : 15 }),
    },
    // halb fünf (= 4:30) / half past four
    { rx: re(`${PREFIX}${B}halb\\s+${H}${E}(?:\\s+uhr${E})?`), read: (m) => ({ h: (num(m[1]) + 11) % 12 || 12, m: 30, explicit: false }) },
    { rx: re(`${PREFIX}${B}half\\s+past\\s+${H}${E}`), read: (m) => ({ h: num(m[1]), m: 30, explicit: false }) },
    // Viertel nach / Viertel vor / dreiviertel / quarter past / quarter to
    { rx: re(`${PREFIX}${B}(?:viertel\\s+nach|quarter\\s+past)\\s+${H}${E}`), read: (m) => ({ h: num(m[1]), m: 15, explicit: false }) },
    {
      rx: re(`${PREFIX}${B}(?:viertel\\s+vor|dreiviertel|drei\\s+viertel|quarter\\s+to)\\s+${H}${E}`),
      read: (m) => ({ h: (num(m[1]) + 11) % 12 || 12, m: 45, explicit: false }),
    },
    // 16:30 / 16.30 Uhr / 4:30 pm (aber kein Datum wie "am 12.12.")
    {
      rx: re(`${PREFIX}(?<!${B}(?:am|vom|zum|den|dem)\\s)${B}(\\d{1,2})[:.](\\d{2})(?!\\.?\\d)${E}(?:\\s*uhr${E})?(?:${AMPM})?`),
      read: (m) => ({ h: Number(m[1]), m: Number(m[2]), explicit: m[1].length === 2 && m[1].startsWith("0"), ampm: ampm(m[3]) }),
    },
    // 16 Uhr / fünf Uhr / 16 Uhr 30
    {
      rx: re(`${PREFIX}${B}${H}\\s*uhr${E}(?:\\s*(\\d{2})${E})?`),
      read: (m) => ({ h: num(m[1]), m: m[2] ? Number(m[2]) : 0, explicit: m[1].length === 2 && m[1].startsWith("0") }),
    },
    // five o'clock
    { rx: re(`${PREFIX}${B}${H}\\s*o['’]?\\s?clock${E}`), read: (m) => ({ h: num(m[1]), m: 0, explicit: false }) },
    // 4 pm / 4pm
    {
      rx: re(`${PREFIX}${B}${H}${AMPM}`),
      read: (m) => {
        const a = ampm(m[2]);
        return a ? { h: num(m[1]), m: 0, explicit: false, ampm: a } : null;
      },
    },
    // um 5 / at 5 (nur mit "um"/"at" davor, sonst wäre "2 Seiten lesen" eine Uhrzeit;
    // ohne "ein", weil "um ein Buch zu kaufen" keine Uhrzeit ist)
    {
      rx: re(`${B}(?:so\\s+)?(?:um|gegen|at|around)\\s+(\\d{1,2}|${HOUR_WORDS.filter((w) => w !== "ein").join("|")})${E}`),
      read: (m) => ({ h: num(m[1]), m: 0, explicit: false }),
    },
  ];
}

function findTime(text: string, lang: string, from = 0): Found | null {
  let best: Found | null = null;
  for (const p of timePatterns(lang)) {
    const slice = text.slice(from);
    const m = slice.match(p.rx);
    if (!m || m.index === undefined) continue;
    const r = p.read(m);
    if (!r) continue;
    if (!r.relative && (!Number.isFinite(r.h) || r.h > 23 || r.m > 59)) continue;
    const found = { ...r, start: from + m.index, end: from + m.index + m[0].length };
    // frühester Treffer gewinnt; bei gleichem Anfang der längere
    if (!best || found.start < best.start || (found.start === best.start && found.end > best.end)) best = found;
  }
  return best;
}

/** Alle Uhrzeiten im Text (für mehrere Aufgaben in einem Satz). */
function findAllTimes(text: string, lang: string): Found[] {
  const all: Found[] = [];
  let from = 0;
  for (;;) {
    const f = findTime(text, lang, from);
    if (!f) return all;
    all.push(f);
    from = f.end;
  }
}

const PARTS: [RegExp, Part][] = [
  [re(`${B}(?:heute\\s+morgen|heute\\s+früh|this\\s+morning|in\\s+the\\s+morning|morgens|vormittags?|früh)${E}`), "morning"],
  [re(`${B}(?:mittags|at\\s+noon|noon)${E}`), "noon"],
  [re(`${B}(?:heute\\s+nachmittag|this\\s+afternoon|in\\s+the\\s+afternoon|nachmittags?)${E}`), "afternoon"],
  [re(`${B}(?:heute\\s+abend|this\\s+evening|in\\s+the\\s+evening|tonight|abends|abend)${E}`), "evening"],
  [re(`${B}(?:heute\\s+nacht|at\\s+night|in\\s+der\\s+nacht|nachts)${E}`), "night"],
];
const PART_DEFAULT: Record<Part, number> = { morning: 8, noon: 12, afternoon: 15, evening: 19, night: 21 };
const TOMORROW = re(`(?<!heute\\s)(?<!guten\\s)${B}(?:morgen|tomorrow)${E}`);
const TODAY = re(`${B}(?:noch\\s+heute|heute|today)${E}`);

/** Mehrdeutige Stunde (z. B. "um 5") sinnvoll auf 24 Stunden bringen. */
function to24(f: Found, part: Part | null, tomorrow: boolean, nowMin: number): number {
  let h = f.h;
  if (f.ampm) return (h % 12) + (f.ampm === "pm" ? 12 : 0);
  if (f.explicit || h === 0 || h > 12) return h;
  if (part === "morning") return h === 12 ? 0 : h;
  if (part === "noon") return h <= 3 ? h + 12 : h;
  if (part === "afternoon" || part === "evening") return h < 12 ? h + 12 : h;
  if (part === "night") return h >= 6 && h < 12 ? h + 12 : h === 12 ? 0 : h;
  if (h === 12) return 12;
  if (tomorrow) return h < 7 ? h + 12 : h;
  // heute: die nächste passende Uhrzeit (z. B. um 14 Uhr gesagt "um 5" → 17:00)
  if (h * 60 + f.m >= nowMin - 30) return h;
  if ((h + 12) * 60 + f.m >= nowMin - 30) h += 12;
  return h;
}

const pad = (n: number) => String(n).padStart(2, "0");

function cut(text: string, start: number, end: number) {
  return `${text.slice(0, start)} ${text.slice(end)}`;
}

function cutAll(text: string, rx: RegExp): { text: string; hit: boolean } {
  const g = new RegExp(rx.source, "giu");
  let hit = false;
  const out = text.replace(g, () => {
    hit = true;
    return " ";
  });
  return { text: out, hit };
}

const FILLER = re("^(?:also|ok(?:ay)?|so|hey|hallo|hi|bitte|please|laurive)\\s*,?\\s+");
const REMIND = [
  re("^erinner(?:e|n)?\\s+mich\\s+(?:bitte\\s+)?(?:daran\\s*,?\\s*)?(?:dass\\s+ich\\s+)?"),
  re("^remind\\s+me\\s+(?:to\\s+|about\\s+|of\\s+)?"),
  re("^(?:nicht\\s+vergessen|vergiss\\s+nicht|don['’]?t\\s+forget(?:\\s+to)?)\\s*:?\\s*"),
];
const INTENT = [
  re("^ich\\s+(?:muss|will|möchte|sollte|soll|werde|wollte|habe\\s+vor)\\s+(?:heute\\s+|noch\\s+)*"),
  re("^(?:i\\s+(?:need|have|want|got)\\s+to|i\\s+must|i\\s+should|i['’]ll|i\\s+will|i['’]m\\s+going\\s+to|i\\s+am\\s+going\\s+to)\\s+"),
];

/** Füllwörter weg, Satzzeichen glätten, erster Buchstabe groß. */
export function cleanTitle(raw: string): string {
  let s = raw.replace(/\s+/g, " ").trim();
  for (let round = 0; round < 3; round++) {
    s = s.replace(FILLER, "");
    let reminded = false;
    for (const rx of REMIND) {
      if (rx.test(s)) {
        s = s.replace(rx, "");
        reminded = true;
      }
    }
    if (reminded) s = s.replace(re("^(?:an|zu|about|of|to)\\s+"), "");
    for (const rx of INTENT) s = s.replace(rx, "");
  }
  s = s
    .replace(re("^(?:und|and|dann|then|noch)\\s+"), "")
    .replace(re("\\s+(?:und|and|dann|then)$"), "")
    .replace(/^[\s,.;:!?–-]+|[\s,.;:!?–-]+$/g, "")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : "";
}

/**
 * Einen Satz in eine Aufgabe verwandeln.
 * nowMin = jetzige Uhrzeit in Minuten (in der Zeitzone des Nutzers), lang z. B. "de-DE".
 */
export function parseSpokenTask(text: string, nowMin: number, lang = "de"): SpokenTask {
  let rest = ` ${text.replace(/\s+/g, " ").trim()} `;
  const f = findTime(rest, lang);
  if (f) rest = cut(rest, f.start, f.end);

  let part: Part | null = null;
  for (const [rx, p] of PARTS) {
    const r = cutAll(rest, rx);
    if (r.hit) {
      part ??= p;
      rest = r.text;
    }
  }
  const tm = cutAll(rest, TOMORROW);
  rest = tm.text;
  let tomorrow = tm.hit;
  rest = cutAll(rest, TODAY).text;

  let time: string | null = null;
  if (f?.relative !== undefined) {
    let total = nowMin + f.relative;
    if (total >= 24 * 60) {
      tomorrow = true;
      total -= 24 * 60;
    }
    time = `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
  } else if (f) {
    time = `${pad(to24(f, part, tomorrow, nowMin))}:${pad(f.m)}`;
  } else if (part) {
    time = `${pad(PART_DEFAULT[part])}:00`;
  }

  const title = cleanTitle(rest) || cleanTitle(text) || text.trim();
  return { title: title.slice(0, 200), time, tomorrow };
}

/** Verbindungswörter zwischen zwei Aufgaben ("Mathe um 4 und Joggen um 6"). */
const JOIN = re(`\\s*[,;.]?\\s*${B}(?:und\\s+dann|und\\s+danach|danach|und|dann|and\\s+then|then|and|außerdem)${E}\\s*|\\s*[,;.]\\s+`);

/**
 * Einen Satz mit evtl. mehreren Aufgaben zerlegen. Getrennt wird nur zwischen zwei
 * Uhrzeiten ("Mathe und Physik um 4" bleibt eine Aufgabe).
 */
export function splitSpokenTasks(text: string, nowMin: number, lang = "de"): SpokenTask[] {
  const clean = text.replace(/\s+/g, " ").trim();
  const times = findAllTimes(clean, lang);
  if (times.length < 2) {
    const one = parseSpokenTask(clean, nowMin, lang);
    return one.title ? [one] : [];
  }
  const cuts: number[] = [];
  let segStart = 0;
  for (let i = 0; i < times.length - 1; i++) {
    const a = times[i];
    const b = times[i + 1];
    const before = clean.slice(segStart, a.start);
    // Uhrzeit vorne ("um 4 Mathe und um 6 Joggen") → am letzten "und" davor trennen,
    // Uhrzeit hinten ("Mathe um 4 und Joggen um 6") → am ersten "und" danach.
    const timeFirst = cleanTitle(cutAll(cutAll(before, TOMORROW).text, TODAY).text) === "";
    const between = clean.slice(a.end, b.start);
    const joins = [...between.matchAll(new RegExp(JOIN.source, "giu"))];
    let at: number;
    if (joins.length > 0) {
      const j = timeFirst ? joins[joins.length - 1] : joins[0];
      at = a.end + (j.index ?? 0);
      cuts.push(at, at + j[0].length);
    } else {
      at = timeFirst ? b.start : a.end;
      cuts.push(at, at);
    }
    segStart = cuts[cuts.length - 1];
  }
  const segments: string[] = [];
  let pos = 0;
  for (let i = 0; i < cuts.length; i += 2) {
    segments.push(clean.slice(pos, cuts[i]));
    pos = cuts[i + 1];
  }
  segments.push(clean.slice(pos));

  const tasks = segments.map((s) => parseSpokenTask(s, nowMin, lang)).filter((x) => x.title);
  // "Morgen Mathe um 4 und Joggen um 6": "morgen" gilt für alle
  if (tasks.some((x) => x.tomorrow)) {
    return segments
      .map((s) => parseSpokenTask(/morgen|tomorrow/i.test(s) ? s : `morgen ${s}`, nowMin, lang))
      .filter((x) => x.title);
  }
  return tasks;
}
