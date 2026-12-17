// Macht aus den Whiteboard-Seiten eine PDF-Datei – direkt auf dem Gerät, ohne Server und
// ohne Zusatz-Paket: Jede Seite wird auf eine unsichtbare Leinwand (Canvas) gezeichnet,
// als JPEG-Bild gespeichert und in eine ganz einfache PDF (A4 hochkant) gepackt.

import { isMobile } from "@/lib/platform";
import type { BoardColor, BoardContent } from "@/lib/docs";

/** Größe einer Seite in Board-Einheiten (A4 hochkant). */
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
/** So weit ragt die schwarze Fläche des Markers links und rechts über den Text (in em). */
export const MARKER_PAD = 0.12;

// Auf Papier immer die hellen Farben (siehe globals.css), auch im dunklen Modus.
const PAPER_COLORS: Record<BoardColor, string> = { ink: "#000000", gold: "#1b7a4a", red: "#000000" };
const SCALE = 1.7; // ≈ 200 dpi auf A4
const FINE_SCALE = 2.6; // ≈ 300 dpi, wenn klein geschrieben wurde (reingezoomt)

/** Weiche Linie durch die Punkte – dieselbe Form wie auf dem Bildschirm (SVG-Pfad). */
export function strokePath(p: number[]): string {
  if (p.length < 2) return "";
  if (p.length === 2) return `M${p[0]} ${p[1]}h0.1`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) {
    d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
  }
  return `${d}L${p[p.length - 2]} ${p[p.length - 1]}`;
}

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

function drawPage(page: BoardContent, fontFamily: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const scale = [...page.texts, ...page.strokes].some((x) => (x.size ?? 1) < 0.7) ? FINE_SCALE : SCALE;
  canvas.width = Math.round(BOARD_W * scale);
  canvas.height = Math.round(BOARD_H * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const stroke of page.strokes) {
    ctx.strokeStyle = PAPER_COLORS[stroke.color];
    ctx.lineWidth = STROKE_WIDTH[stroke.color] * (stroke.size ?? 1);
    ctx.stroke(new Path2D(strokePath(stroke.points)));
  }

  ctx.textBaseline = "alphabetic";
  for (const item of page.texts) {
    const size = TEXT_SIZE * (item.size ?? 1);
    ctx.font = `${size}px ${fontFamily}`;
    const metrics = ctx.measureText("Hg");
    const ascent = metrics.fontBoundingBoxAscent;
    const lineHeight = size * TEXT_LINE;
    const baseline = (lineHeight - ascent - metrics.fontBoundingBoxDescent) / 2 + ascent;
    wrap(ctx, item.text, BOARD_W - item.x - TEXT_MARGIN).forEach((line, i) => {
      const y = item.y + i * lineHeight + baseline;
      ctx.fillStyle = PAPER_COLORS[item.color];
      if (item.color === "red" && line.trim()) {
        const pad = size * MARKER_PAD;
        ctx.fillRect(item.x - pad, y - ascent, ctx.measureText(line.trimEnd()).width + 2 * pad, ascent + metrics.fontBoundingBoxDescent);
        ctx.fillStyle = "#ffffff";
      }
      ctx.fillText(line, item.x, y);
    });
  }
  return canvas;
}

function jpegBytes(canvas: HTMLCanvasElement): Uint8Array {
  const base64 = canvas.toDataURL("image/jpeg", 0.92).split(",")[1];
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

/** Kleinste gültige PDF: pro Seite ein Bild, das die ganze A4-Seite füllt. */
function buildPdf(images: { bytes: Uint8Array; width: number; height: number }[]): Blob {
  const A4_W = 595.28;
  const A4_H = 841.89;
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

  // Objekt 1 = Katalog, 2 = Seitenliste, danach je Seite drei: Seite, Inhalt, Bild.
  const first = (i: number) => 3 + i * 3;
  push("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, i) => `${first(i)} 0 R`).join(" ")}] >>`);
  images.forEach((image, i) => {
    const id = first(i);
    const content = `q ${A4_W} 0 0 ${A4_H} 0 0 cm /Im Do Q`;
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Contents ${id + 1} 0 R /Resources << /XObject << /Im ${id + 2} 0 R >> >> >>`,
    );
    object(id + 1, `<< /Length ${content.length} >>`, content);
    object(
      id + 2,
      `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.bytes.length} >>`,
      image.bytes,
    );
  });

  const count = 3 + images.length * 3;
  const xref = size;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++) push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: "application/pdf" });
}

export function boardPdf(pages: BoardContent[], fontFamily: string, name: string): File {
  const images = pages.map((page) => {
    const canvas = drawPage(page, fontFamily);
    return { bytes: jpegBytes(canvas), width: canvas.width, height: canvas.height };
  });
  return new File([buildPdf(images)], name, { type: "application/pdf" });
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
