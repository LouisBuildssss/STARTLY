// Der Laurive-Lorbeerkranz (zwei Zweige + Band) als Zeichen – z. B. im Logo und im Alarm.
// Farbe kommt von außen (currentColor), damit er auf hell und dunkel passt.
// Bewegung (globals.css): moving="grow" = wächst Blatt für Blatt, moving="wait" = Ladezeichen.

import type { CSSProperties } from "react";

const CX = 60;
const CY = 60;
const R = 42;
const LEAF_PAIRS = 7;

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

/** "order" = an welcher Stelle (von unten gezählt) das Blatt an der Reihe ist. */
function Leaf({ deg, angle, length, width, opacity, order }: { deg: number; angle: number; length: number; width: number; opacity: number; order: number }) {
  const p = polar(deg, R);
  return (
    <g transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${angle.toFixed(1)})`}>
      <path d={leafPath(length, width)} fill="currentColor" fillOpacity={opacity} stroke="none" className="leaf" style={{ "--i": order } as CSSProperties} />
    </g>
  );
}

/** Ein Zweig: Stiel als Bogen plus Blatt-Paare entlang des Bogens. */
function Branch({ side, strokeScale }: { side: "left" | "right"; strokeScale: number }) {
  // Winkel im Bild: 90° = unten, 180° = links, 270° = oben.
  const dir = side === "left" ? 1 : -1;
  const start = 90 + dir * 18;
  const step = 22;
  const positions = Array.from({ length: LEAF_PAIRS }, (_, i) => start + dir * i * step);
  const end = positions[positions.length - 1] + dir * 9;
  const a = polar(start - dir * 8, R);
  const b = polar(end, R);
  const sweep = side === "left" ? 1 : 0;
  const tilt = 40;

  return (
    <g>
      <path d={`M${a.x.toFixed(2)} ${a.y.toFixed(2)} A${R} ${R} 0 0 ${sweep} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`} fill="none" strokeWidth={1.5 * strokeScale} pathLength={1} className="stem" />
      {positions.map((deg, i) => {
        const tangent = deg + dir * 90; // Richtung, in die der Zweig wächst
        return (
          <g key={i}>
            <Leaf deg={deg} angle={tangent - dir * tilt} length={12.5} width={3.4} opacity={1} order={i} />
            <Leaf deg={deg + dir * 6} angle={tangent + dir * tilt} length={11} width={3.1} opacity={0.55} order={i + 0.5} />
          </g>
        );
      })}
      <Leaf deg={end} angle={end + dir * 90 - dir * 8} length={11} width={3.1} opacity={1} order={LEAF_PAIRS} />
    </g>
  );
}

export function LaurelWreath({ className = "h-8 w-8", strokeScale = 1, moving }: { className?: string; strokeScale?: number; moving?: "grow" | "wait" }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={`${className} ${moving === "grow" ? "wreath-grow" : moving === "wait" ? "wreath-wait" : ""}`}
      stroke="currentColor"
      strokeWidth={2.4 * strokeScale}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <Branch side="left" strokeScale={strokeScale} />
      <Branch side="right" strokeScale={strokeScale} />
      {/* Band unten, wo die Zweige zusammenkommen */}
      <g fill="none" strokeWidth={1.6 * strokeScale}>
        <path d="M53 99 L64 108" />
        <path d="M67 99 L56 108" />
      </g>
    </svg>
  );
}
