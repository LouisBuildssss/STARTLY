// Macht aus den Whiteboard-Seiten eine PDF-Datei – direkt auf dem Gerät, ohne Server und
// ohne Zusatz-Paket: Alles wird auf eine unsichtbare Leinwand (Canvas) gezeichnet, als
// JPEG-Bild gespeichert und in eine ganz einfache PDF gepackt.
//
// Passt alles auf die erste Seite, ist das Blatt A4. Sonst ist das Blatt so groß wie das Board,
// und man zoomt in der PDF heran. Ein einziges Bild wäre dann unscharf, deshalb besteht das Blatt
// aus Kacheln: fein, wo klein geschrieben wurde, grob bei großer Schrift, gar keine, wo nichts ist.

import {
  BOARD_H,
  BOARD_W,
  STROKE_WIDTH,
  TEXT_LINE,
  TEXT_SIZE,
  fitsFirstPage,
  overlaps,
  strokeBox,
  strokePath,
  textWidth,
  union,
  type Box,
} from "@/lib/boardView";
import { isMobile } from "@/lib/platform";
import type { BoardColor, BoardContent, BoardStroke, BoardText } from "@/lib/docs";

/** So weit ragt die schwarze Fläche des Markers links und rechts über den Text (in em). */
export const MARKER_PAD = 0.12;

// Auf Papier immer die hellen Farben (siehe globals.css), auch im dunklen Modus.
const PAPER_COLORS: Record<BoardColor, string> = { ink: "#000000", gold: "#1b7a4a", red: "#000000" };
const TILE_PX = 2500; // größte Kante einer Kachel (iPhones schaffen nur etwa 16 Millionen Pixel pro Leinwand)
const QUALITY = [1.7, 1.2, 0.85, 0.6, 0.4, 0.25]; // Pixel pro Einheit bei normaler Schrift (1,7 ≈ 200 dpi)
const MAX_PIXELS = 45_000_000; // alle Kacheln eines Blatts zusammen – sonst dauert es zu lange
const A4_W = 595.28; // in Punkt
const A4_H = 841.89;
const MAX_SIDE = 14_000; // größer darf ein PDF-Blatt nicht sein

/** Text in Zeilen umbrechen – wie der Browser: an Leerzeichen, sehr lange Wörter mittendrin. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const fits = (s: string) => ctx.measureText(s.trimEnd()).width <= maxWidth;
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/(?<= )/)) {
      if (fits(line + word)) {
        line += word;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const char of word) {
        if (line && !fits(line + char)) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Etwas zum Zeichnen: wo es steht, wie groß es ist und wie man es auf die Leinwand bringt. */
type Item = { box: Box; size: number; draw: (ctx: CanvasRenderingContext2D) => void };

function strokeItem(stroke: BoardStroke): Item {
  const path = new Path2D(strokePath(stroke.points));
  const size = stroke.size ?? 1;
  return {
    box: strokeBox(stroke),
    size,
    draw(ctx) {
      ctx.strokeStyle = PAPER_COLORS[stroke.color];
      ctx.lineWidth = STROKE_WIDTH[stroke.color] * size;
      ctx.stroke(path);
    },
  };
}

function textItem(measure: CanvasRenderingContext2D, item: BoardText, fontFamily: string): Item {
  const size = TEXT_SIZE * (item.size ?? 1);
  const font = `${size}px ${fontFamily}`;
  measure.font = font;
  const metrics = measure.measureText("Hg");
  const ascent = metrics.fontBoundingBoxAscent;
  const descent = metrics.fontBoundingBoxDescent;
  const lineHeight = size * TEXT_LINE;
  const baseline = (lineHeight - ascent - descent) / 2 + ascent;
  const pad = size * MARKER_PAD;
  const lines = wrap(measure, item.text, textWidth(item)).map((text) => ({ text, width: measure.measureText(text.trimEnd()).width }));
  return {
    box: { x: item.x - pad, y: item.y, w: Math.max(...lines.map((l) => l.width)) + 2 * pad, h: lines.length * lineHeight },
    size: item.size ?? 1,
    draw(ctx) {
      ctx.font = font;
      lines.forEach((line, i) => {
        const y = item.y + i * lineHeight + baseline;
        ctx.fillStyle = PAPER_COLORS[item.color];
        if (item.color === "red" && line.text.trim()) {
          ctx.fillRect(item.x - pad, y - ascent, line.width + 2 * pad, ascent + descent);
          ctx.fillStyle = "#ffffff";
        }
        ctx.fillText(line.text, item.x, y);
      });
    },
  };
}

type Tile = { box: Box; scale: number; items: Item[] };

/** Teilt das Blatt so lange, bis jede Kachel scharf genug gezeichnet werden kann. Leere Stellen fallen weg. */
function tiles(box: Box, items: Item[], quality: number, coarsest: number): Tile[] {
  const inside = items.filter((item) => overlaps(item.box, box));
  if (inside.length === 0) return [];
  const scale = Math.max(coarsest, ...inside.map((item) => quality / item.size));
  if (Math.max(box.w, box.h) * scale <= TILE_PX) return [{ box, scale, items: inside }];
  const halves: Box[] =
    box.w > box.h
      ? [
          { ...box, w: box.w / 2 },
          { ...box, w: box.w / 2, x: box.x + box.w / 2 },
        ]
      : [
          { ...box, h: box.h / 2 },
          { ...box, h: box.h / 2, y: box.y + box.h / 2 },
        ];
  return halves.flatMap((half) => tiles(half, inside, quality, coarsest));
}

type Image = { bytes: Uint8Array; width: number; height: number; box: Box };
type Sheet = { box: Box; images: Image[] };

function drawTile(canvas: HTMLCanvasElement, { box, scale, items }: Tile): Image {
  // Ein Pixel mehr nach rechts und unten: Die Kacheln überlappen, sonst sieht man in der PDF feine Nähte.
  canvas.width = Math.ceil(box.w * scale) + 1;
  canvas.height = Math.ceil(box.h * scale) + 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, -box.x * scale, -box.y * scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.textBaseline = "alphabetic";
  for (const item of items) item.draw(ctx);
  const base64 = canvas.toDataURL("image/jpeg", 0.92).split(",")[1];
  return {
    bytes: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)),
    width: canvas.width,
    height: canvas.height,
    box: { x: box.x, y: box.y, w: canvas.width / scale, h: canvas.height / scale },
  };
}

function drawSheet(page: BoardContent, fontFamily: string): Sheet {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  const items = [...page.strokes.map(strokeItem), ...page.texts.map((item) => textItem(ctx, item, fontFamily))];
  let box: Box = { x: 0, y: 0, w: BOARD_W, h: BOARD_H };
  const all = items.map((item) => item.box).reduce(union);
  if (!fitsFirstPage(all)) {
    const margin = Math.max(all.w, all.h) * 0.03;
    box = { x: all.x - margin, y: all.y - margin, w: all.w + 2 * margin, h: all.h + 2 * margin };
  }
  const coarsest = (TILE_PX - 100) / Math.max(box.w, box.h);
  const pixels = (list: Tile[]) => list.reduce((sum, x) => sum + x.box.w * x.box.h * x.scale ** 2, 0);
  let plan: Tile[] = [];
  for (const quality of QUALITY) {
    plan = tiles(box, items, quality, coarsest);
    if (pixels(plan) <= MAX_PIXELS) break;
  }
  return { box, images: plan.map((tile) => drawTile(canvas, tile)) };
}

/** Kleinste gültige PDF: pro Whiteboard-Seite ein Blatt, darauf die Kacheln. */
function buildPdf(sheets: Sheet[]): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = new Uint8Array(typeof part === "string" ? encoder.encode(part) : part);
    chunks.push(bytes);
    size += bytes.length;
  };
  const object = (id: number, dict: string, stream?: string | Uint8Array) => {
    offsets[id] = size;
    push(`${id} 0 obj\n${dict}\n`);
    if (stream !== undefined) {
      push("stream\n");
      push(stream);
      push("\nendstream\n");
    }
    push("endobj\n");
  };

  // Objekt 1 = Katalog, 2 = Liste der Blätter, danach je Blatt: Blatt, Inhalt, seine Bilder.
  let count = 3;
  const first = sheets.map((sheet) => {
    const id = count;
    count += 2 + sheet.images.length;
    return id;
  });
  push("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${sheets.length} /Kids [${first.map((id) => `${id} 0 R`).join(" ")}] >>`);
  sheets.forEach(({ box, images }, i) => {
    const id = first[i];
    const isA4 = box.w === BOARD_W && box.h === BOARD_H;
    const pt = isA4 ? A4_W / BOARD_W : Math.min(A4_W / BOARD_W, MAX_SIDE / Math.max(box.w, box.h)); // Punkt pro Board-Einheit
    const width = box.w * pt;
    const height = isA4 ? A4_H : box.h * pt;
    const n = (value: number) => value.toFixed(3);
    // In einer PDF zählt die Höhe von unten nach oben.
    const content = images
      .map(
        ({ box: at }, k) =>
          `q ${n(at.w * pt)} 0 0 ${n(at.h * pt)} ${n((at.x - box.x) * pt)} ${n(height - (at.y - box.y + at.h) * pt)} cm /I${k} Do Q`,
      )
      .join("\n");
    const names = images.map((_, k) => `/I${k} ${id + 2 + k} 0 R`).join(" ");
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(width)} ${n(height)}] /Contents ${id + 1} 0 R /Resources << /XObject << ${names} >> >> >>`,
    );
    object(id + 1, `<< /Length ${content.length} >>`, content);
    images.forEach((image, k) =>
      object(
        id + 2 + k,
        `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.bytes.length} >>`,
        image.bytes,
      ),
    );
  });

  const xref = size;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++) push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: "application/pdf" });
}

export function boardPdf(pages: BoardContent[], fontFamily: string, name: string): File {
  return new File([buildPdf(pages.map((page) => drawSheet(page, fontFamily)))], name, { type: "application/pdf" });
}

/**
 * Handy: Teilen-Menü öffnen (dort "In Dateien sichern", WhatsApp, Drucken …) – ein normaler
 * Download klappt in installierten iPhone-Web-Apps nicht zuverlässig. Computer: herunterladen.
 * Muss direkt nach einem Tipp aufgerufen werden, sonst blockt das Handy das Menü.
 */
export async function shareOrDownload(file: File): Promise<void> {
  if (isMobile() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // Menü wieder geschlossen
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
