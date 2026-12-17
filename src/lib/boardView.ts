// Maße und Bildausschnitt ("Kamera") für das Whiteboard.
//
// Das Board hat keinen Rand: Positionen dürfen beliebig groß und auch negativ sein. Die Seite, mit
// der man anfängt (1000 × 1414 = A4 hochkant, links oben bei 0/0), ist nur der erste Ausschnitt.

import type { BoardColor, BoardContent, BoardStroke, BoardText } from "@/lib/docs";

/** So viel Board passt bei 100 % in den Rahmen. */
export const BOARD_W = 1000;
export const BOARD_H = 1414;
export const TEXT_SIZE = 54;
export const TEXT_LINE = 1.25;
export const TEXT_MARGIN = 30;
/*
  Drei Stifte: Schwarz, Grün und Marker (dicker Strich bzw. weiße Schrift auf Schwarz).
  Die Namen "gold" (= Grün) und "red" (= Marker) stehen so in schon gespeicherten Seiten –
  Rot war für Wichtiges da, und wichtig heißt in Laurive "umgekehrt".
*/
export const STROKE_WIDTH: Record<BoardColor, number> = { ink: 7, gold: 7, red: 22 };

export type Box = { x: number; y: number; w: number; h: number };
/** x/y: welche Stelle des Boards links oben im Rahmen liegt. zoom 1 = 100 %. */
export type Camera = { x: number; y: number; zoom: number };

export const HOME: Camera = { x: 0, y: 0, zoom: 1 };
export const MAX_ZOOM = 5;
const MIN_ZOOM = 0.01; // 1 % – in den Rahmen passen dann 10.000 Seiten

export const isHome = (c: Camera) => Math.abs(c.zoom - 1) < 0.001 && Math.abs(c.x) < 0.5 && Math.abs(c.y) < 0.5;

/** Der sichtbare Ausschnitt. */
export const viewBox = (c: Camera): Box => ({ x: c.x, y: c.y, w: BOARD_W / c.zoom, h: BOARD_H / c.zoom });

/** Anderer Zoom, aber die Mitte bleibt, wo sie ist. Fast genau auf der ersten Seite → ganz genau. */
export function zoomAround(c: Camera, zoom: number): Camera {
  const next = { zoom, x: c.x + (BOARD_W / c.zoom - BOARD_W / zoom) / 2, y: c.y + (BOARD_H / c.zoom - BOARD_H / zoom) / 2 };
  return Math.abs(zoom - 1) < 0.001 && Math.abs(next.x) < 40 && Math.abs(next.y) < 40 ? HOME : next;
}

/** Ausschnitt, in dem dieser Kasten ganz zu sehen ist (höchstens so nah wie maxZoom). */
export function frame(box: Box, maxZoom: number): Camera {
  const zoom = Math.min(maxZoom, (BOARD_W * 0.9) / box.w, (BOARD_H * 0.88) / box.h);
  return { zoom, x: box.x + (box.w - BOARD_W / zoom) / 2, y: box.y + (box.h - BOARD_H / zoom) / 2 };
}

// ---------- Wie groß ist das, was darauf steht? ----------

/** So breit darf ein Text werden, bevor er umbricht. Früher ging das immer bis zum Rand der ersten Seite. */
export const textWidth = (item: BoardText) => item.width ?? Math.max(BOARD_W - item.x - TEXT_MARGIN, TEXT_SIZE * (item.size ?? 1));

// Striche und Texte werden nie verändert, nur ersetzt – deshalb muss jeder nur einmal gemessen werden.
const measured = new WeakMap<BoardText | BoardStroke, Box>();

function remember<T extends BoardText | BoardStroke>(item: T, measure: (item: T) => Box): Box {
  const known = measured.get(item);
  if (known) return known;
  const box = measure(item);
  measured.set(item, box);
  return box;
}

export const strokeBox = (stroke: BoardStroke) =>
  remember(stroke, ({ points, color, size = 1 }) => {
    const pad = (STROKE_WIDTH[color] * size) / 2;
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < points.length; i += 2) {
      left = Math.min(left, points[i]);
      right = Math.max(right, points[i]);
      top = Math.min(top, points[i + 1]);
      bottom = Math.max(bottom, points[i + 1]);
    }
    return { x: left - pad, y: top - pad, w: right - left + 2 * pad, h: bottom - top + 2 * pad };
  });

/** Geschätzt über die Zahl der Buchstaben – genau genug, um alles ins Bild zu holen. */
export const textBox = (text: BoardText) =>
  remember(text, (item) => {
    const em = TEXT_SIZE * (item.size ?? 1);
    const letter = em * 0.42;
    const width = textWidth(item);
    const perLine = Math.max(1, Math.floor(width / letter));
    const paragraphs = item.text.split("\n").map((p) => p.length);
    const lines = paragraphs.reduce((sum, n) => sum + Math.max(1, Math.ceil(n / perLine)), 0);
    return { x: item.x, y: item.y, w: Math.min(width, Math.max(1, ...paragraphs) * letter), h: lines * em * TEXT_LINE };
  });

export const union = (a: Box, b: Box): Box => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

export const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Passt alles auf die erste Seite? (Etwas Spielraum, weil Texte nur geschätzt sind.) */
export const fitsFirstPage = (b: Box, slack = 60) =>
  b.x >= -slack && b.y >= -slack && b.x + b.w <= BOARD_W + slack && b.y + b.h <= BOARD_H + slack;

const boxes = (content: BoardContent) => [...content.texts.map(textBox), ...content.strokes.map(strokeBox)];

/** Ausschnitt, der alles zeigt: meistens die erste Seite, bei größeren Boards so weit weg wie nötig. */
export function overview(content: BoardContent): Camera {
  const all = boxes(content);
  if (all.length === 0) return HOME;
  const box = all.reduce(union);
  return fitsFirstPage(box) ? HOME : frame(box, 1);
}

/** So weit kann man wegzoomen – auf jeden Fall so weit, dass alles ins Bild passt. */
export const minZoom = (content: BoardContent) => Math.min(MIN_ZOOM, overview(content).zoom);

/** Ist von dem, was auf dem Board steht, gerade irgendetwas im Bild? */
export const showsAnything = (content: BoardContent, camera: Camera) => boxes(content).some((b) => overlaps(b, viewBox(camera)));

/** Weiche Linie durch die Punkte (SVG-Pfad) – auf dem Bildschirm und in der PDF dieselbe. */
export function strokePath(p: number[]): string {
  if (p.length < 2) return "";
  if (p.length === 2) return `M${p[0]} ${p[1]}h0.1`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) {
    d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
  }
  return `${d}L${p[p.length - 2]} ${p[p.length - 1]}`;
}
