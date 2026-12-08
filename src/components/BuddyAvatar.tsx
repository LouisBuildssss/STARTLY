// Der Buddy: eine schlichte, edle Figur (Brustbild) im Coral-Poloshirt, die mit den
// erledigten Aufgaben wächst.
// - Kraft (Sport): breitere Schultern, kräftigerer Hals und Arme, Brustmuskeln
// - Glaube (Bibel, Gebet): Kreuz-Kette, dann eine Bibel, ganz oben ein Lichtschein
// - Wissen (Lesen, Schule): Stift in der Brusttasche, Brille, Bücherstapel, Doktorhut
// Er atmet und blinzelt; wenn "cheer" hochzählt, springt er kurz und es sprühen Funken
// (Bewegungen stehen in globals.css und sind aus, wenn das Handy "Bewegung reduzieren" will).
// Farbe kommt von außen (currentColor); Haut/Papier in der Kartenfarbe.

import type { CSSProperties } from "react";
import type { Trait } from "@/lib/buddyStats";

const CX = 100;
const SKIN = "var(--color-card)";
const SHIRT = "var(--color-accent)";

// Lorbeer-Logo auf der linken Brust: Mitte und Blätter des linken Zweigs [dx, dy, Winkel]
const EX = CX - 27;
const EY = 136;
const LEAVES: [number, number, number][] = [
  [4.6, 6.2, -165],
  [8.2, 1.6, -120],
  [7.9, -3.8, -80],
];

type Levels = Record<Trait, number>;

export function BuddyAvatar({
  levels,
  className = "h-20 w-[73px]",
  compact = false,
  title,
  cheer = 0,
  wave = false,
}: {
  levels: Levels;
  className?: string;
  compact?: boolean;
  title?: string;
  /** Jedes Hochzählen lässt den Buddy einmal jubeln (0 = nie). */
  cheer?: number;
  /** true = hebt einmal den Arm und winkt (zur Begrüßung). */
  wave?: boolean;
}) {
  const s = levels.strength;
  const f = levels.faith;
  const m = levels.mind;

  // Körper-Maße – wachsen mit der Kraft-Stufe
  const nw = 9 + s * 1.6; // halbe Halsbreite
  const sw = 52 + s * 7; // halbe Schulterbreite (Außenkante Arm)
  const aw = 15 + s * 3.5; // Armbreite
  const bulge = s * 2.2; // wie weit der Oberarm nach außen wölbt
  const trapY = 116 - s * 1.5; // Schulterhöhe (Nackenmuskeln heben sie an)
  const hemY = 168; // Ärmelsaum
  const bottom = 232;

  const main = compact ? 3.2 : 2;
  const thin = compact ? 2 : 1.3;

  // Hemd: Nacken → Schulter → Ärmel → Saum → Achsel → Seite → unten (links), dann gespiegelt
  const side = (k: 1 | -1) => {
    const x = (dx: number) => (CX + k * dx).toFixed(1);
    return {
      neck: `${x(nw + 2)} 104`,
      traps: `C${x(nw + 10)} 108 ${x(sw - 26)} ${trapY - 1} ${x(sw - 14)} ${trapY}`,
      delt: `C${x(sw - 4)} ${trapY + 1} ${x(sw + bulge * 0.4)} 126 ${x(sw + bulge * 0.4)} 140`,
      sleeve: `L${x(sw + bulge * 0.3)} ${hemY}`,
      hem: `L${x(sw - aw - 1)} ${hemY}`,
      pit: `L${x(sw - aw - 1)} 150`,
      flank: `L${x(sw - aw - 5 - s * 1.5)} ${bottom}`,
    };
  };
  const L = side(-1);
  const R = side(1);
  const shirt = [
    `M${L.neck}`,
    L.traps,
    L.delt,
    L.sleeve,
    L.hem,
    L.pit,
    L.flank,
    // rechts von unten nach oben
    `L${(CX + sw - aw - 5 - s * 1.5).toFixed(1)} ${bottom}`,
    `L${(CX + sw - aw - 1).toFixed(1)} 150`,
    `L${(CX + sw - aw - 1).toFixed(1)} ${hemY}`,
    `L${(CX + sw + bulge * 0.3).toFixed(1)} ${hemY}`,
    `L${(CX + sw + bulge * 0.4).toFixed(1)} 140`,
    `C${(CX + sw + bulge * 0.4).toFixed(1)} 126 ${(CX + sw - 4).toFixed(1)} ${trapY + 1} ${(CX + sw - 14).toFixed(1)} ${trapY}`,
    `C${(CX + sw - 26).toFixed(1)} ${trapY - 1} ${(CX + nw + 10).toFixed(1)} 108 ${R.neck}`,
    // Ausschnitt zurück nach links
    `Q${CX} 122 ${L.neck}`,
    "Z",
  ].join(" ");

  // Arme unterhalb des Ärmels (mit Bizeps-Wölbung)
  const arm = (k: 1 | -1) => {
    const x = (dx: number) => (CX + k * dx).toFixed(1);
    return [
      `M${x(sw - aw - 0.5)} ${hemY - 4}`,
      `L${x(sw + bulge * 0.3 - 0.5)} ${hemY - 4}`,
      `C${x(sw + bulge)} ${hemY + 18} ${x(sw + bulge * 0.6)} ${hemY + 40} ${x(sw - 3)} ${bottom}`,
      `L${x(sw - aw + 1)} ${bottom}`,
      `C${x(sw - aw - bulge * 0.4)} ${hemY + 36} ${x(sw - aw - bulge * 0.3)} ${hemY + 14} ${x(sw - aw - 0.5)} ${hemY - 4}`,
      "Z",
    ].join(" ");
  };

  // Polo-Kragen: zwei Spitzen, die den offenen Ausschnitt (V) einrahmen
  const collar = (k: 1 | -1) => {
    const x = (dx: number) => (CX + k * dx).toFixed(1);
    return [
      `M${x(nw + 0.5)} 98.5`,
      `Q${x(nw + 9)} 99 ${x(nw + 17)} 107`,
      `L${x(7)} 128`,
      `L${x(0.8)} 113`,
      "Z",
    ].join(" ");
  };

  // Funken beim Jubeln: kurze Coral-Striche, die vom Kopf nach außen fliegen
  const sparks = Array.from({ length: 10 }, (_, i) => {
    const a = (-90 + (i - 4.5) * 24) * (Math.PI / 180);
    const r1 = 44;
    const r2 = 52;
    const fly = 12;
    return {
      x1: CX + Math.cos(a) * r1,
      y1: 62 + Math.sin(a) * r1,
      x2: CX + Math.cos(a) * r2,
      y2: 62 + Math.sin(a) * r2,
      style: { "--dx": `${(Math.cos(a) * fly).toFixed(1)}px`, "--dy": `${(Math.sin(a) * fly).toFixed(1)}px`, animationDelay: `${(i % 3) * 40}ms` } as CSSProperties,
    };
  });

  // Winken: Der rechte Arm hängt erst wie sonst, dann klappt der Unterarm am Ellbogen
  // nach außen hoch, winkt und geht wieder runter. Dafür wird der hängende Arm kurz
  // durch Oberarm-Stück + beweglichen Unterarm ersetzt (Bewegung in globals.css).
  const openL = CX + sw - aw - 0.5; // Ärmelöffnung links/rechts
  const openR = CX + sw + bulge * 0.3 - 0.5;
  const w1 = aw * 0.9; // Unterarm am Ellbogen
  const w2 = aw * 0.62; // am Handgelenk
  const elbowX = (openL + openR) / 2;
  const elbowY = hemY + 16;
  const wristY = elbowY - 62;
  const tilt = 22 - s * 4; // je breiter die Schultern, desto steiler (Hand bleibt im Bild)
  const elbowCap = `A${(w1 / 2).toFixed(1)} ${(w1 / 2).toFixed(1)} 0 0 1 ${(elbowX - w1 / 2).toFixed(1)} ${elbowY}`;
  // Unterarm + offene Hand als EIN Umriss (keine Linie quer übers Handgelenk).
  // Hand: Innenfläche, oben vier Finger als kleine Bögen (rechts kleiner Finger, links Zeigefinger).
  const pw = w2 * 1.35 + 2; // Handbreite
  const ph = pw * 1.25; // Handhöhe
  const hl = elbowX - pw / 2;
  const hr = elbowX + pw / 2;
  const fr = pw / 8; // Finger-Radius
  const fy = wristY - ph + fr;
  const fingerOff = [2, 0, -1, 0.5];
  const n = (v: number) => v.toFixed(1);
  const waveArm = [
    `M${n(elbowX + w1 / 2)} ${elbowY}`,
    `L${n(elbowX + w2 / 2)} ${wristY}`,
    `C${n(hr)} ${n(wristY - 2)} ${n(hr)} ${n(wristY - ph * 0.3)} ${n(hr)} ${n(wristY - ph * 0.45)}`,
    `L${n(hr)} ${n(fy + fingerOff[0])}`,
    ...fingerOff.map((off, i) => {
      const x = hr - 2 * fr * (i + 1);
      const next = fingerOff[i + 1];
      return `A${n(fr)} ${n(fr)} 0 0 0 ${n(x)} ${n(fy + off)}` + (next !== undefined ? ` L${n(x)} ${n(fy + next)}` : "");
    }),
    `L${n(hl)} ${n(wristY - ph * 0.45)}`,
    `C${n(hl)} ${n(wristY - ph * 0.3)} ${n(hl)} ${n(wristY - 2)} ${n(elbowX - w2 / 2)} ${wristY}`,
    `L${n(elbowX - w1 / 2)} ${elbowY}`,
    `A${n(w1 / 2)} ${n(w1 / 2)} 0 0 0 ${n(elbowX + w1 / 2)} ${elbowY}`,
    "Z",
  ].join(" ");
  const thumb = { cx: hl - 0.5, cy: wristY - ph * 0.32, rx: 2.6 + s * 0.3, ry: pw * 0.36 };

  const pendantY = 123;
  const cross = f >= 2 ? 7.5 : 5;

  return (
    <svg
      viewBox="0 0 200 220"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={main}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {/* key: bei jedem Jubeln neu einhängen, damit die Sprung-Bewegung von vorn startet */}
      <g key={cheer} className={cheer ? "buddy-cheer" : undefined}>
      <g className="buddy-breathe">
      {/* Glaube 4: Lichtschein hinter dem Kopf */}
      {f >= 4 && (
        <g>
          <circle cx={CX} cy={62} r={44} fill="currentColor" fillOpacity={0.06} strokeOpacity={0.3} strokeWidth={thin} />
          {Array.from({ length: 16 }, (_, i) => {
            const a = (i / 16) * Math.PI * 2;
            return (
              <line
                key={i}
                x1={CX + Math.cos(a) * 49}
                y1={62 + Math.sin(a) * 49}
                x2={CX + Math.cos(a) * 55}
                y2={62 + Math.sin(a) * 55}
                strokeOpacity={0.3}
                strokeWidth={thin}
              />
            );
          })}
        </g>
      )}

      {/* Arme, Hals */}
      <path d={arm(-1)} fill={SKIN} />
      <path d={arm(1)} fill={SKIN} className={wave ? "buddy-wave-rest" : undefined} />
      {wave && (
        // Oberarm-Stück bis zum Ellbogen (nur während des Winkens sichtbar)
        <path
          className="buddy-wave-stub"
          d={`M${openL.toFixed(1)} ${hemY - 4} L${openR.toFixed(1)} ${hemY - 4} L${(elbowX + w1 / 2).toFixed(1)} ${elbowY} ${elbowCap} Z`}
          fill={SKIN}
        />
      )}
      {s >= 4 && !compact && (
        <g strokeWidth={thin} strokeOpacity={0.55}>
          <path d={`M${CX - sw + aw * 0.35} ${hemY + 8} Q${CX - sw + aw * 0.7} ${hemY + 20} ${CX - sw + aw * 0.5} ${hemY + 34}`} />
          <path d={`M${CX + sw - aw * 0.35} ${hemY + 8} Q${CX + sw - aw * 0.7} ${hemY + 20} ${CX + sw - aw * 0.5} ${hemY + 34}`} />
        </g>
      )}
      <path d={`M${CX - nw} 84 L${CX - nw - 1} 114 L${CX + nw + 1} 114 L${CX + nw} 84 Z`} fill={SKIN} />

      {/* Poloshirt in Coral (erst deckend, damit Hals und Arme nicht durchscheinen) */}
      <path d={shirt} fill={SKIN} stroke="none" />
      <path d={shirt} fill={SHIRT} fillOpacity={0.7} />

      {/* Polo-Details: Rippbündchen an den Ärmeln, Knopfleiste, kleines Lorbeer-Logo */}
      {!compact && (
        <g strokeWidth={thin} strokeOpacity={0.45}>
          <path d={`M${CX - sw - bulge * 0.3 + 0.6} ${hemY - 6} L${CX - sw + aw + 1} ${hemY - 6}`} />
          <path d={`M${CX + sw + bulge * 0.3 - 0.6} ${hemY - 6} L${CX + sw - aw - 1} ${hemY - 6}`} />
        </g>
      )}
      {!compact && (
        <g>
          <path d={`M${CX - 4.5} 116 L${CX - 4.5} 146 L${CX + 4.5} 146 L${CX + 4.5} 116`} strokeWidth={thin} strokeOpacity={0.55} />
          <g stroke="none" fill="currentColor" fillOpacity={0.75}>
            <circle cx={CX} cy={131} r={1.7} />
            <circle cx={CX} cy={140} r={1.7} />
          </g>
          {/* Lorbeer-Logo: zwei kleine Zweige mit je drei Blättern (wie gestickt) */}
          <g opacity={0.8}>
            {([-1, 1] as const).map((k) => (
              <g key={k}>
                <path d={`M${EX + k * 1.2} ${EY + 7.5} Q${EX + k * 9} ${EY + 5.5} ${EX + k * 6.8} ${EY - 5.5}`} strokeWidth={1.1} />
                {LEAVES.map(([dx, dy, deg], i) => (
                  <ellipse
                    key={i}
                    cx={EX + k * dx}
                    cy={EY + dy}
                    rx={2.9}
                    ry={1.25}
                    transform={`rotate(${k === -1 ? deg : 180 - deg} ${EX + k * dx} ${EY + dy})`}
                    fill="currentColor"
                    stroke="none"
                  />
                ))}
              </g>
            ))}
          </g>
        </g>
      )}

      {/* Kraft: Brustmuskeln (je stärker, desto deutlicher) */}
      {s >= 2 && (
        <g strokeWidth={thin} strokeOpacity={s >= 3 ? 0.7 : 0.5}>
          <path d={`M${CX - 6} ${146 + s} Q${CX - sw * 0.42} ${156 + s} ${CX - sw + aw + 7} ${145}`} />
          <path d={`M${CX + 6} ${146 + s} Q${CX + sw * 0.42} ${156 + s} ${CX + sw - aw - 7} ${145}`} />
        </g>
      )}

      {/* Wissen 1: Brusttasche mit Stift */}
      {m >= 1 && (
        <g>
          <path d={`M${CX + 13} 140 L${CX + 13} 153 L${CX + 28} 153 L${CX + 28} 140`} strokeWidth={thin} />
          <line x1={CX + 23} y1={133} x2={CX + 23} y2={147} strokeWidth={main + 0.8} />
        </g>
      )}

      {/* Polo-Kragen (über Knopfleiste und Hemd) */}
      {([-1, 1] as const).map((k) => (
        <g key={k}>
          <path d={collar(k)} fill={SKIN} stroke="none" />
          <path d={collar(k)} fill={SHIRT} fillOpacity={0.85} strokeWidth={compact ? main : thin + 0.3} />
        </g>
      ))}

      {/* Glaube 1–2: Kette mit Kreuz (Kreuz mit hellem Rand, damit es sich von der Knopfleiste abhebt) */}
      {f >= 1 && (
        <g>
          <path d={`M${CX - nw * 0.45} 107 Q${CX} 139 ${CX + nw * 0.45} 107`} strokeWidth={compact ? 1.6 : 1} strokeOpacity={0.8} />
          <g stroke={SKIN} strokeWidth={main + 2.5}>
            <line x1={CX} y1={pendantY} x2={CX} y2={pendantY + cross * 1.6} />
            <line x1={CX - cross / 2} y1={pendantY + cross * 0.5} x2={CX + cross / 2} y2={pendantY + cross * 0.5} />
          </g>
          <line x1={CX} y1={pendantY} x2={CX} y2={pendantY + cross * 1.6} strokeWidth={main} />
          <line x1={CX - cross / 2} y1={pendantY + cross * 0.5} x2={CX + cross / 2} y2={pendantY + cross * 0.5} strokeWidth={main} />
        </g>
      )}

      {/* Kopf: Ohren, Gesicht, Haare */}
      <ellipse cx={CX - 23} cy={67} rx={3.6} ry={6} fill={SKIN} />
      <ellipse cx={CX + 23} cy={67} rx={3.6} ry={6} fill={SKIN} />
      <ellipse cx={CX} cy={64} rx={23} ry={27} fill={SKIN} />
      <path
        d={`M${CX - 23.5} 63 C${CX - 25} 44 ${CX - 14} 34 ${CX} 34 C${CX + 14} 34 ${CX + 25} 44 ${CX + 23.5} 63 C${CX + 21} 52 ${CX + 16} 46 ${CX + 6} 45 C${CX - 4} 44 ${CX - 10} 49 ${CX - 14} 47 C${CX - 18} 49 ${CX - 22} 54 ${CX - 23.5} 63 Z`}
        fill="currentColor"
        fillOpacity={0.9}
      />
      <g stroke="none" fill="currentColor" className="buddy-blink">
        <circle cx={CX - 9} cy={66} r={compact ? 2.4 : 1.9} />
        <circle cx={CX + 9} cy={66} r={compact ? 2.4 : 1.9} />
      </g>
      {!compact && (
        <g strokeWidth={thin + 0.2}>
          <path d={`M${CX - 13} 59.5 Q${CX - 9} 57.6 ${CX - 5} 59.5`} />
          <path d={`M${CX + 5} 59.5 Q${CX + 9} 57.6 ${CX + 13} 59.5`} />
          <path d={`M${CX + 0.5} 69 Q${CX - 2.5} 75 ${CX + 1} 76`} strokeWidth={thin} />
        </g>
      )}
      <path d={`M${CX - 5} 82 Q${CX} 84.5 ${CX + 5} 82`} strokeWidth={compact ? main : thin + 0.3} />

      {/* Wissen 2: Brille */}
      {m >= 2 && (
        <g strokeWidth={compact ? 2 : 1.5}>
          <circle cx={CX - 9} cy={66} r={6.5} />
          <circle cx={CX + 9} cy={66} r={6.5} />
          <path d={`M${CX - 2.5} 65.5 Q${CX} 64 ${CX + 2.5} 65.5`} />
          <path d={`M${CX - 15.5} 65 L${CX - 22} 63`} />
          <path d={`M${CX + 15.5} 65 L${CX + 22} 63`} />
        </g>
      )}

      {/* Wissen 4: Doktorhut */}
      {m >= 4 && (
        <g>
          <path d={`M${CX - 17} 40 L${CX - 17} 49 Q${CX} 55 ${CX + 17} 49 L${CX + 17} 40 Z`} fill="currentColor" fillOpacity={0.85} />
          <path d={`M${CX} 25 L${CX + 33} 35 L${CX} 45 L${CX - 33} 35 Z`} fill="currentColor" />
          <path d={`M${CX + 24} 37.5 L${CX + 26} 55`} strokeWidth={thin} />
          <rect x={CX + 24} y={54} width={4} height={6} rx={1} fill="currentColor" stroke="none" />
        </g>
      )}

      {/* Glaube 3: Bibel vorne links */}
      {f >= 3 && (
        <g transform="translate(20 180) rotate(-6)">
          <rect x={2.5} y={2.5} width={46} height={34} rx={3} fill={SKIN} strokeWidth={thin} />
          <rect x={0} y={0} width={46} height={34} rx={3} fill="currentColor" />
          <g stroke={SKIN} strokeWidth={compact ? 3 : 2.2}>
            <line x1={23} y1={7} x2={23} y2={27} />
            <line x1={16.5} y1={13} x2={29.5} y2={13} />
          </g>
        </g>
      )}

      {/* Wissen 3–4: Bücherstapel vorne rechts */}
      {m >= 3 && (
        <g transform="translate(130 186)">
          {m >= 4 && <rect x={2} y={-12} width={44} height={12} rx={2} fill="currentColor" fillOpacity={0.45} strokeWidth={thin} />}
          <rect x={6} y={0} width={42} height={12} rx={2} fill="currentColor" fillOpacity={0.7} strokeWidth={thin} />
          <rect x={0} y={12} width={50} height={13} rx={2} fill="currentColor" fillOpacity={0.95} strokeWidth={thin} />
          <g stroke={SKIN} strokeWidth={thin}>
            <line x1={6} y1={18.5} x2={40} y2={18.5} />
            <line x1={12} y1={6} x2={42} y2={6} />
          </g>
        </g>
      )}

      {/* Winken zur Begrüßung (unsichtbar, außer während der Bewegung) */}
      {wave && (
        <g
          className="buddy-wave-arm"
          style={{ transformOrigin: `${elbowX.toFixed(1)}px ${elbowY}px`, "--down": `${180 - tilt}deg` } as CSSProperties}
        >
          {/* gezeichnet senkrecht nach oben, dann um "tilt" nach außen gekippt */}
          <g transform={`rotate(${tilt} ${elbowX.toFixed(1)} ${elbowY})`}>
          {/* Daumen (hinter der Hand, zeigt zum Kopf) */}
          <ellipse
            cx={thumb.cx}
            cy={thumb.cy}
            rx={thumb.rx}
            ry={thumb.ry}
            transform={`rotate(-38 ${n(thumb.cx)} ${n(thumb.cy)})`}
            fill={SKIN}
          />
          <path d={waveArm} fill={SKIN} />
          {!compact && (
            <g strokeWidth={thin} strokeOpacity={0.6}>
              {[1, 2, 3].map((k) => (
                <line key={k} x1={hr - 2 * fr * k} y1={fy + 2.5} x2={hr - 2 * fr * k} y2={fy + fr * 3} />
              ))}
            </g>
          )}
          </g>
        </g>
      )}
      </g>
      </g>

      {/* Jubel-Funken (unsichtbar, solange nicht gejubelt wird) */}
      {cheer > 0 && (
        <g key={`sparks-${cheer}`} stroke={SHIRT} strokeWidth={compact ? 4 : 2.6}>
          {sparks.map((p, i) => (
            <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} className="buddy-spark" style={p.style} />
          ))}
        </g>
      )}
    </svg>
  );
}
