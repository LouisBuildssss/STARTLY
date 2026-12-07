// Das Laurive-Gesicht: ein ruhiges Gesicht in einem Lorbeerkranz.
// Je nach Stimmung ändert sich der Ausdruck – und wenn Aufgaben liegen bleiben,
// verliert der Kranz Blätter ("Deine Lorbeeren welken").
// Farbe kommt von außen (currentColor), damit es auf hell und dunkel passt.

export type Mood = "proud" | "happy" | "calm" | "worried" | "sad" | "angry";

const CX = 60;
const CY = 60;
const R = 42;

/** Wie viele Blatt-Paare pro Zweig noch dran sind (voller Kranz = 7). */
const LEAVES: Record<Mood, number> = { proud: 7, happy: 7, calm: 7, worried: 6, sad: 4, angry: 3 };

function polar(deg: number, radius: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: CX + radius * Math.cos(rad), y: CY + radius * Math.sin(rad) };
}

/** Ein spitzes Lorbeerblatt: beginnt am Stiel (0,0) und zeigt nach rechts. */
function leafPath(length: number, width: number) {
  const l = length;
  const w = width;
  return `M0 0 C${l * 0.28} ${-w} ${l * 0.72} ${-w} ${l} 0 C${l * 0.72} ${w} ${l * 0.28} ${w} 0 0Z`;
}

function Leaf({ deg, angle, length, width, opacity }: { deg: number; angle: number; length: number; width: number; opacity: number }) {
  const p = polar(deg, R);
  return (
    <path
      d={leafPath(length, width)}
      transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${angle.toFixed(1)})`}
      fill="currentColor"
      fillOpacity={opacity}
      stroke="none"
    />
  );
}

/** Ein Zweig des Kranzes: Stiel als Bogen plus Blatt-Paare entlang des Bogens. */
function Branch({ side, count, droop }: { side: "left" | "right"; count: number; droop: number }) {
  // Winkel im Bild: 90° = unten, 180° = links, 270° = oben (bzw. -90° oben rechts).
  const dir = side === "left" ? 1 : -1;
  const start = 90 + dir * 18;
  const step = 22;
  const positions = Array.from({ length: count }, (_, i) => start + dir * i * step);
  const end = (positions[positions.length - 1] ?? start) + dir * 9;

  const a = polar(start - dir * 8, R);
  const b = polar(end, R);
  const sweep = side === "left" ? 1 : 0;
  // Je hängender (welker), desto enger liegen die Blätter am Stiel.
  const tilt = 40 - droop;

  return (
    <g>
      <path d={`M${a.x.toFixed(2)} ${a.y.toFixed(2)} A${R} ${R} 0 0 ${sweep} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`} fill="none" strokeWidth="1.5" />
      {positions.map((deg, i) => {
        const tangent = deg + dir * 90; // Richtung, in die der Zweig wächst
        return (
          <g key={i}>
            {/* außen: kräftig, innen: etwas zarter und leicht versetzt */}
            <Leaf deg={deg} angle={tangent - dir * tilt} length={12.5} width={3.4} opacity={1} />
            <Leaf deg={deg + dir * 6} angle={tangent + dir * tilt} length={11} width={3.1} opacity={0.55} />
          </g>
        );
      })}
      {/* Blatt an der Spitze des Zweigs */}
      {count > 0 && <Leaf deg={end} angle={end + dir * 90 - dir * 8} length={11} width={3.1} opacity={1} />}
    </g>
  );
}

function Eyes({ mood }: { mood: Mood }) {
  if (mood === "proud") {
    // geschlossene, lächelnde Augen
    return (
      <g fill="none">
        <path d="M46 58 q4 -4.5 8 0" />
        <path d="M66 58 q4 -4.5 8 0" />
      </g>
    );
  }
  return (
    <g stroke="none" fill="currentColor">
      <circle cx="50" cy="57" r="3" />
      <circle cx="70" cy="57" r="3" />
    </g>
  );
}

function Brows({ mood }: { mood: Mood }) {
  switch (mood) {
    case "worried":
      return (
        <g fill="none">
          <path d="M45 50.5 L54 48.5" />
          <path d="M75 50.5 L66 48.5" />
        </g>
      );
    case "sad":
      return (
        <g fill="none">
          <path d="M45 51.5 L54 47.5" />
          <path d="M75 51.5 L66 47.5" />
        </g>
      );
    case "angry":
      return (
        <g fill="none">
          <path d="M45 47.5 L54 51" />
          <path d="M75 47.5 L66 51" />
        </g>
      );
    default:
      return null;
  }
}

const MOUTHS: Record<Mood, string> = {
  proud: "M49 67 q11 10 22 0",
  happy: "M50 68 q10 8 20 0",
  calm: "M52 69.5 q8 3.5 16 0",
  worried: "M51 71 q4.5 -2.5 9 0 q4.5 2.5 9 0",
  sad: "M51 73.5 q9 -7 18 0",
  angry: "M51 73 q9 -5 18 0",
};

/** Nur der Kranz (zwei Zweige + Band), z. B. für das Logo. */
function Wreath({ leaves = 7, droop = 0 }: { leaves?: number; droop?: number }) {
  return (
    <>
      <Branch side="left" count={leaves} droop={droop} />
      <Branch side="right" count={leaves} droop={droop} />
      {/* Band unten, wo die Zweige zusammenkommen */}
      <g fill="none" strokeWidth="1.6">
        <path d="M53 99 L64 108" />
        <path d="M67 99 L56 108" />
      </g>
    </>
  );
}

/** Der volle Lorbeerkranz ohne Gesicht – das Laurive-Zeichen. */
export function LaurelWreath({ className = "h-8 w-8", strokeScale = 1 }: { className?: string; strokeScale?: number }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      stroke="currentColor"
      strokeWidth={2.4 * strokeScale}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <Wreath />
    </svg>
  );
}

export function LauriveFace({ mood, className = "h-14 w-14", title }: { mood: Mood; className?: string; title?: string }) {
  const leaves = LEAVES[mood];
  const droop = mood === "sad" || mood === "angry" ? 18 : mood === "worried" ? 6 : 0;
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <Wreath leaves={leaves} droop={droop} />
      <Eyes mood={mood} />
      <Brows mood={mood} />
      <path d={MOUTHS[mood]} fill="none" />
      {mood === "sad" && <path d="M73 62.5 q-2.2 3.4 0 5.6 q2.2 -2.2 0 -5.6z" fill="currentColor" stroke="none" opacity="0.7" />}
    </svg>
  );
}
