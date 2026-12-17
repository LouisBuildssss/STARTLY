"use client";
// Das Whiteboard zum Anfassen: graue Wand, Alu-Rahmen mit schwarzen Ecken und unten eine Ablage.
// Stifte und Schwamm auf der Ablage SIND die Werkzeuge – was man in der Hand hat, ist angehoben.
// Licht und Schatten (Verläufe) gibt es in Laurive nur hier; sie stehen in globals.css ("Whiteboard").
// Ein echtes Whiteboard ist immer weiß, deshalb sind die Farben hier in beiden Modi gleich.

import { useId, type ReactNode } from "react";
import { InkBlock } from "@/components/motion";
import type { BoardColor } from "@/lib/docs";
import { t } from "@/messages/en";

const corners = ["left-0 top-0", "right-0 top-0", "bottom-0 left-0", "bottom-0 right-0"];
const pens: BoardColor[] = ["ink", "gold", "red"];

/** Wand, Rahmen und Ablage. "controls" = die Knöpfe unter dem Board. */
export function Whiteboard({ children, tray, controls }: { children: ReactNode; tray: ReactNode; controls: ReactNode }) {
  return (
    <div className="board-wall -mx-5 px-3 pb-2 pt-3">
      {/* So groß, dass die Ablage noch auf den Bildschirm passt – aber nie so klein, dass die Schrift unter 16px fällt. */}
      <div className="relative mx-auto max-w-[max(318px,calc((100dvh-368px-env(safe-area-inset-top)-env(safe-area-inset-bottom))*0.707+20px))]">
        <div className="board-frame relative isolate rounded-[4px] px-[10px] pb-[14px] pt-[10px]">
          {corners.map((at) => (
            <span key={at} aria-hidden="true" className={`board-cap absolute h-6 w-6 rounded-[4px] ${at}`} />
          ))}
          <div className="relative">{children}</div>
        </div>
        {tray}
      </div>
      {controls}
    </div>
  );
}

/** Kleine Auswahl unter dem Board: ein grüner Block gleitet hinter das Gewählte. */
export function Choice({
  options,
  index,
  onPick,
  faded = false,
}: {
  options: { label: string; icon: ReactNode }[];
  index: number;
  onPick: (index: number) => void;
  faded?: boolean;
}) {
  return (
    <div className={`relative isolate bg-canvas transition-opacity ${faded ? "opacity-50" : ""}`}>
      <InkBlock index={index} count={options.length} />
      <div className="invert-layer flex">
        {options.map((x, i) => (
          <button
            key={x.label}
            type="button"
            aria-label={x.label}
            aria-pressed={!faded && index === i}
            onMouseDown={keepFocus}
            onClick={() => onPick(i)}
            className="press flex h-11 w-11 items-center justify-center"
          >
            {x.icon}
          </button>
        ))}
      </div>
      <InkBlock tint index={index} count={options.length} />
    </div>
  );
}

/** Am Computer bleibt das Schreibfeld offen, wenn man mitten im Schreiben Stift oder Größe wechselt. */
const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault();

/** Ablage mit drei Stiften und Schwamm. */
export function Tray({
  color,
  erasing,
  onPen,
  onEraser,
}: {
  color: BoardColor;
  erasing: boolean;
  onPen: (c: BoardColor) => void;
  onEraser: () => void;
}) {
  return (
    <div className="pointer-events-none relative z-10 mx-auto -mt-[22px] flex h-11 w-[92%] justify-evenly">
      <span aria-hidden="true" className="board-tray absolute inset-x-0 top-[22px] h-2" />
      {pens.map((c) => (
        <TrayItem key={c} label={t.board.colors[c]} held={!erasing && color === c} onClick={() => onPen(c)}>
          <Pen color={c} />
        </TrayItem>
      ))}
      <TrayItem label={t.board.eraser} held={erasing} onClick={onEraser}>
        <Eraser />
      </TrayItem>
    </div>
  );
}

function TrayItem({ label, held, onClick, children }: { label: string; held: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={held}
      onMouseDown={keepFocus}
      onClick={onClick}
      className="pointer-events-auto relative h-11 w-[72px] focus-visible:outline-2 focus-visible:outline-leaf-dark"
    >
      <span
        className={`board-item absolute bottom-[22px] left-1/2 block ${held ? "-translate-x-1/2 -translate-y-3 -rotate-[9deg]" : "-translate-x-1/2"}`}
      >
        {children}
      </span>
      {/* Grün = gerade aktiv, wie überall in der App */}
      <span
        aria-hidden="true"
        className={`absolute left-1/2 top-[35px] h-[3px] w-7 -translate-x-1/2 bg-leaf transition-opacity ${held ? "" : "opacity-0"}`}
      />
    </button>
  );
}

/** Liegender Stift: links die Kappe in der Stiftfarbe, rechts der Schaft. Der Marker ist dick und ganz schwarz. */
function Pen({ color }: { color: BoardColor }) {
  const id = useId();
  const thick = color === "red";
  const h = thick ? 17 : 12;
  const tone = color === "gold" ? "var(--color-leaf-dark)" : "#141414";
  return (
    <svg width="68" height={h} viewBox={`0 0 68 ${h}`} aria-hidden="true" className="block">
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={thick ? "#4a4a4a" : "#ffffff"} />
          <stop offset="0.5" stopColor={thick ? "#232323" : "#eceeef"} />
          <stop offset="1" stopColor={thick ? "#0c0c0c" : "#a9aeb2"} />
        </linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="0.4" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.4" />
        </linearGradient>
      </defs>
      <rect x="25" y="0.8" width="40" height={h - 1.6} rx="1.5" fill={`url(#${id}b)`} />
      <rect x="64" y="2.2" width="4" height={h - 4.4} rx="1.2" fill={tone} />
      <rect x="56" y="0.8" width="3" height={h - 1.6} fill={thick ? "#f4f4f4" : tone} />
      {thick && <rect x="31" y="0.8" width="3" height={h - 1.6} fill="#f4f4f4" />}
      <rect x="0" y="0" width="28" height={h} rx="2.2" fill={tone} />
      <rect x="0" y="0" width="28" height={h} rx="2.2" fill={`url(#${id}s)`} />
      <rect x="4" y={h * 0.26} width="20" height="1" rx="0.5" fill="#ffffff" opacity="0.45" />
    </svg>
  );
}

/** Schwamm: schwarzer Griff, darunter der graue Filz. */
function Eraser() {
  const id = useId();
  return (
    <svg width="54" height="22" viewBox="0 0 54 22" aria-hidden="true" className="block">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a5d60" />
          <stop offset="0.25" stopColor="#2b2d2f" />
          <stop offset="1" stopColor="#121314" />
        </linearGradient>
      </defs>
      <rect x="2" y="13" width="50" height="9" rx="1" fill="#8b9094" />
      <path d="M4 16v6M10 16v6M16 16v6M22 16v6M28 16v6M34 16v6M40 16v6M46 16v6" stroke="#777c80" strokeWidth="1" />
      <rect x="0" y="0" width="54" height="15" rx="3" fill={`url(#${id})`} />
      <rect x="5" y="3" width="44" height="1" rx="0.5" fill="#ffffff" opacity="0.3" />
    </svg>
  );
}
