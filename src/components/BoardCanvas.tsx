"use client";
// Eine Whiteboard-Seite (A4 hochkant) zum Schreiben und Malen.
// - "text": auf eine freie Stelle tippen → dort schreiben; Text antippen → ändern, ziehen → verschieben
// - "pen": mit dem Finger (oder der Maus) malen
// - "eraser": über Striche wischen oder Text antippen → weg
// - zwei Finger (oder Strg + Mausrad): zoomen und verschieben. Was man schreibt, ist auf dem
//   Bildschirm immer gleich groß – reingezoomt wird es auf dem Board also kleiner.
// Alle Positionen stehen in Board-Einheiten (1000 × 1414), damit es auf jedem Gerät und
// in der PDF gleich aussieht. Die Schriftgröße hängt deshalb an der Breite des Boards (cqw).

import {
  memo,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from "react";
import { flushSync } from "react-dom";
import { BOARD_H, BOARD_W, MARKER_PAD, STROKE_WIDTH, TEXT_LINE, TEXT_MARGIN, TEXT_SIZE, strokePath } from "@/lib/boardPdf";
import type { BoardColor, BoardContent, BoardStroke, BoardText } from "@/lib/docs";
import { t } from "@/messages/en";

export type BoardTool = "text" | "pen" | "eraser";
export const MAX_ZOOM = 5;

export type BoardHandle = {
  /** Vergrößern um die Mitte des sichtbaren Ausschnitts. */
  zoomTo: (zoom: number) => void;
  /** Den Text, der gerade geschrieben wird, umfärben oder größer/kleiner machen. */
  restyle: (look: { color?: BoardColor; factor?: number }) => void;
};

type Point = { x: number; y: number };

/** Farbe der Stifte; "red" ist der Marker (siehe boardPdf.ts). Das Board ist immer weiß, also in beiden Modi gleich. */
const boardColorClass: Record<BoardColor, string> = { ink: "text-stage", gold: "text-leaf-dark", red: "text-stage" };

const MAX_TEXT = 800;
const ERASER_RADIUS = 26;
const MIN_FONT_PX = 16; // kleiner, und das iPhone vergrößert beim Schreiben die ganze App
const textStyle = (size = 1) => ({ fontSize: `${(TEXT_SIZE * size) / 10}cqw`, lineHeight: TEXT_LINE });

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);
const place = (x: number, y: number) => ({ left: `${(x / BOARD_W) * 100}%`, top: `${(y / BOARD_H) * 100}%` });

/** Striche neu zu zeichnen kostet Zeit – nur, wenn sich wirklich einer geändert hat. */
const Strokes = memo(function Strokes({ strokes }: { strokes: BoardStroke[] }) {
  return strokes.map((s) => (
    <path key={s.id} d={strokePath(s.points)} strokeWidth={STROKE_WIDTH[s.color] * (s.size ?? 1)} className={boardColorClass[s.color]} />
  ));
});

/** Berührt der Radierer (kleiner Kreis) diesen Strich? */
function touches(stroke: BoardStroke, x: number, y: number, radius: number): boolean {
  const p = stroke.points;
  const reach = radius + (STROKE_WIDTH[stroke.color] * (stroke.size ?? 1)) / 2;
  for (let i = 0; i < p.length; i += 2) {
    const ax = p[i];
    const ay = p[i + 1];
    const bx = p[i + 2] ?? ax;
    const by = p[i + 3] ?? ay;
    const len = (bx - ax) ** 2 + (by - ay) ** 2;
    const k = len === 0 ? 0 : clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len, 0, 1);
    if (Math.hypot(x - ax - k * (bx - ax), y - ay - k * (by - ay)) <= reach) return true;
  }
  return false;
}

export function BoardCanvas({
  ref,
  content,
  tool,
  color,
  factor,
  zoom,
  onZoom,
  onChange,
}: {
  ref?: Ref<BoardHandle>;
  content: BoardContent;
  tool: BoardTool;
  color: BoardColor;
  /** Gewählte Größe, wie man sie auf dem Bildschirm sieht (1 = normal). */
  factor: number;
  zoom: number;
  onZoom: (zoom: number) => void;
  /** Neuer Inhalt. step = false: gehört noch zur selben Bewegung (kein eigener "Undo"-Schritt). */
  onChange: (next: BoardContent, step: boolean) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null); // das Fenster im Rahmen; scrollt, wenn man reingezoomt hat
  const boardRef = useRef<HTMLDivElement>(null); // die ganze Seite, "zoom"-mal so breit wie das Fenster
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [live, setLive] = useState<number[] | null>(null);
  const [editing, setEditing] = useState<BoardText | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  // Was der Finger gerade macht (nur einer gleichzeitig).
  const gesture = useRef<{ pointer: number; points: number[]; content: BoardContent; erased: boolean } | null>(null);
  const pinch = useRef<{ distance: number; zoom: number; point: Point } | null>(null);
  const pinchEnd = useRef(-1000);
  const dragStart = useRef<{ item: BoardText; dx: number; dy: number; startX: number; startY: number; moved: boolean } | null>(null);
  const wasEditing = useRef(false);
  const justDragged = useRef(false);
  const editStep = useRef(true); // Erste Änderung beim Schreiben = ein eigener "Undo"-Schritt

  /** Größe auf dem Board: reingezoomt kleiner. */
  const sizeFor = (f: number) => Math.round((f / zoom) * 1000) / 1000;
  const size = sizeFor(factor);
  /** Reingezoomt feiner als ganze Einheiten, sonst wird kleine Handschrift eckig. */
  const snap = (n: number) => (zoom > 1 ? Math.round(n * 10) / 10 : Math.round(n));

  // ---------- Zoomen ----------

  /** Welche Stelle der Seite (0–1) liegt an diesem Punkt des Fensters? */
  function pointAt(at: Point): Point {
    const view = scrollRef.current!;
    const board = boardRef.current!;
    return { x: (view.scrollLeft + at.x) / board.offsetWidth, y: (view.scrollTop + at.y) / board.offsetHeight };
  }

  /** Vergrößern, sodass die Stelle "point" der Seite am Punkt "at" des Fensters liegt. */
  function zoomTo(next: number, at?: Point, point?: Point) {
    const view = scrollRef.current!;
    const anchor = at ?? { x: view.clientWidth / 2, y: view.clientHeight / 2 };
    const keep = point ?? pointAt(anchor);
    flushSync(() => onZoom(clamp(next, 1, MAX_ZOOM)));
    view.scrollLeft = keep.x * boardRef.current!.offsetWidth - anchor.x;
    view.scrollTop = keep.y * boardRef.current!.offsetHeight - anchor.y;
  }

  /** Mitte und Abstand der zwei Finger, gemessen im Fenster. */
  function fingers(e: TouchEvent) {
    const [a, b] = [e.touches[0], e.touches[1]];
    const rect = scrollRef.current!.getBoundingClientRect();
    return {
      at: { x: (a.clientX + b.clientX) / 2 - rect.left, y: (a.clientY + b.clientY) / 2 - rect.top },
      distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
    };
  }

  const onTouch = useEffectEvent((e: TouchEvent) => {
    if (e.touches.length < 2) {
      if (!pinch.current) return;
      pinch.current = null;
      pinchEnd.current = e.timeStamp;
      if (zoom < 1.08) zoomTo(1);
      return;
    }
    if (e.cancelable) e.preventDefault();
    const { at, distance } = fingers(e);
    if (e.type === "touchmove" && pinch.current) {
      zoomTo((pinch.current.zoom * distance) / pinch.current.distance, at, pinch.current.point);
      return;
    }
    // Der zweite Finger ist da: Was der erste angefangen hat (Strich, Verschieben), zählt nicht.
    gesture.current = null;
    dragStart.current = null;
    setLive(null);
    setDrag(null);
    pinch.current = { distance, zoom, point: pointAt(at) };
  });

  // Computer: Strg + Mausrad bzw. zwei Finger auf dem Touchpad.
  const onWheel = useEffectEvent((e: WheelEvent) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const rect = scrollRef.current!.getBoundingClientRect();
    zoomTo(zoom * Math.exp(-clamp(e.deltaY, -60, 60) / 150), { x: e.clientX - rect.left, y: e.clientY - rect.top });
  });

  // Von Hand angemeldet, weil React diese Ereignisse "passiv" anmeldet (preventDefault ginge nicht).
  useEffect(() => {
    const view = scrollRef.current!;
    const stop = new AbortController();
    const options = { passive: false, signal: stop.signal };
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) {
      view.addEventListener(type, (e) => onTouch(e), options);
    }
    view.addEventListener("wheel", (e) => onWheel(e), options);
    return () => stop.abort();
  }, []);

  function position(e: { clientX: number; clientY: number }) {
    const rect = boardRef.current!.getBoundingClientRect();
    return {
      x: clamp(((e.clientX - rect.left) / rect.width) * BOARD_W, 0, BOARD_W),
      y: clamp(((e.clientY - rect.top) / rect.height) * BOARD_H, 0, BOARD_H),
    };
  }

  // ---------- Malen und Radieren ----------

  function erase(x: number, y: number) {
    const g = gesture.current!;
    const strokes = g.content.strokes.filter((s) => !touches(s, x, y, (ERASER_RADIUS * factor) / zoom));
    if (strokes.length === g.content.strokes.length) return;
    g.content = { ...g.content, strokes };
    onChange(g.content, !g.erased);
    g.erased = true;
  }

  function down(e: ReactPointerEvent) {
    wasEditing.current = editing !== null;
    if (tool === "text" || gesture.current || pinch.current || e.button !== 0) return;
    const { x, y } = position(e);
    gesture.current = { pointer: e.pointerId, points: [snap(x), snap(y)], content, erased: false };
    // Radiert wird erst beim Wischen oder Loslassen – vielleicht kommt noch ein zweiter Finger zum Zoomen.
    if (tool === "pen") {
      boardRef.current!.setPointerCapture(e.pointerId);
      setLive(gesture.current.points);
    }
  }

  function move(e: ReactPointerEvent) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    if (e.buttons === 0) return up(e); // Maus neben dem Board losgelassen
    if (tool === "eraser") {
      if (!g.erased) erase(g.points[0], g.points[1]);
      const { x, y } = position(e);
      return erase(x, y);
    }
    const native = e.nativeEvent;
    const events = native.getCoalescedEvents?.() ?? [];
    for (const point of events.length > 0 ? events : [native]) {
      const { x, y } = position(point);
      const p = g.points;
      if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) < 4 / zoom) continue;
      g.points = [...p, snap(x), snap(y)];
    }
    setLive(g.points);
  }

  function up(e: ReactPointerEvent) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    if (tool === "eraser" && !g.erased) erase(g.points[0], g.points[1]);
    gesture.current = null;
    if (tool !== "pen") return;
    setLive(null);
    onChange({ ...content, strokes: [...content.strokes, { id: crypto.randomUUID(), color, points: g.points, size }] }, true);
  }

  // ---------- Schreiben ----------

  /** Schreibfeld öffnen. flushSync + focus direkt im Tipp, sonst öffnet das iPhone keine Tastatur. */
  function edit(item: BoardText) {
    editStep.current = true;
    // Klein Geschriebenes zum Ändern heranholen, bis man es gut lesen kann.
    const view = scrollRef.current!;
    const font = (view.clientWidth / BOARD_W) * TEXT_SIZE * (item.size ?? 1); // in Pixeln, ohne Zoom
    if (font * zoom < MIN_FONT_PX)
      zoomTo((MIN_FONT_PX + 0.5) / font, { x: 20, y: view.clientHeight / 3 }, { x: item.x / BOARD_W, y: item.y / BOARD_H });
    flushSync(() => setEditing(item));
    const field = editorRef.current;
    if (!field) return;
    fit(field);
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }

  /**
   * Jeder Buchstabe landet sofort auf der Seite (nicht erst beim Schließen des Felds) –
   * sonst ginge Text verloren, wenn man mitten im Schreiben auf "PDF" oder einen Tab tippt.
   */
  function commit(item: BoardText) {
    const others = content.texts.filter((x) => x.id !== item.id);
    onChange({ ...content, texts: item.text.trim() ? [...others, item] : others }, editStep.current);
    editStep.current = false;
  }

  function finishEditing() {
    setEditing(null);
  }

  function restyle(look: { color?: BoardColor; factor?: number }) {
    if (!editing) return;
    const next = { ...editing, color: look.color ?? editing.color, size: look.factor ? sizeFor(look.factor) : editing.size };
    flushSync(() => setEditing(next));
    const field = editorRef.current;
    if (!field) return;
    const fitted = { ...next, y: Math.min(next.y, fit(field)) };
    setEditing(fitted);
    if (!fitted.text.trim()) return;
    editStep.current = true;
    commit(fitted);
  }

  /** Höhe ans Geschriebene anpassen. Gibt zurück, wie weit unten das Feld höchstens stehen darf. */
  function fit(field: HTMLTextAreaElement): number {
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
    const unit = boardRef.current!.clientHeight / BOARD_H;
    return Math.max(16, Math.round(BOARD_H - field.scrollHeight / unit - 16));
  }

  function write(field: HTMLTextAreaElement) {
    if (!editing) return;
    // Ragt der Text unten aus der Seite, rutscht er nach oben.
    const next = { ...editing, text: field.value, y: Math.min(editing.y, fit(field)) };
    setEditing(next);
    commit(next);
  }

  /** Nach dem Zoomen melden manche Handys noch einen Tipp – der zählt nicht. */
  const afterPinch = (e: { timeStamp: number }) => e.timeStamp - pinchEnd.current < 350;

  function clickBoard(e: { clientX: number; clientY: number; timeStamp: number }) {
    if (tool !== "text" || afterPinch(e)) return;
    // Erster Tipp daneben schließt nur das Schreibfeld, erst der nächste fängt neu an.
    if (wasEditing.current) {
      editorRef.current?.blur();
      return;
    }
    const { x, y } = position(e);
    edit({
      id: crypto.randomUUID(),
      x: snap(clamp(x, TEXT_MARGIN * Math.min(1, size), Math.max(TEXT_MARGIN, BOARD_W - 300 * size))),
      y: snap(clamp(y - (TEXT_SIZE * size * TEXT_LINE) / 2, 16 * Math.min(1, size), BOARD_H - 90 * size)),
      text: "",
      color,
      size,
    });
  }

  function clickText(item: BoardText) {
    if (justDragged.current) {
      justDragged.current = false;
      return;
    }
    if (tool === "eraser") onChange({ ...content, texts: content.texts.filter((x) => x.id !== item.id) }, true);
    else if (tool === "text") edit(item);
  }

  // Text verschieben: erst ab ein paar Pixeln, damit ein normaler Tipp "ändern" bleibt.
  function textDown(e: ReactPointerEvent, item: BoardText) {
    justDragged.current = false;
    if (tool !== "text" || pinch.current || e.button !== 0) return;
    const { x, y } = position(e);
    dragStart.current = { item, dx: x - item.x, dy: y - item.y, startX: e.clientX, startY: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function textMove(e: ReactPointerEvent) {
    const d = dragStart.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 8) return;
    d.moved = true;
    const { x, y } = position(e);
    const s = d.item.size ?? 1;
    setDrag({
      id: d.item.id,
      x: snap(clamp(x - d.dx, 0, BOARD_W - 150 * s)),
      y: snap(clamp(y - d.dy, 0, BOARD_H - 80 * s)),
    });
  }

  function textUp() {
    const d = dragStart.current;
    dragStart.current = null;
    if (!d?.moved || !drag) return;
    justDragged.current = true;
    onChange({ ...content, texts: content.texts.map((x) => (x.id === drag.id ? { ...x, x: drag.x, y: drag.y } : x)) }, true);
    setDrag(null);
  }

  useImperativeHandle(ref, () => ({ zoomTo: (next) => zoomTo(next), restyle }));

  const empty = content.texts.length === 0 && content.strokes.length === 0 && !editing && !live;
  const textClass = "absolute font-display [overflow-wrap:anywhere]";

  return (
    <div
      data-testid="board"
      className="board-surface relative w-full overflow-hidden text-stage"
      style={{ aspectRatio: `${BOARD_W} / ${BOARD_H}` }}
    >
      <div
        ref={scrollRef}
        className={`absolute inset-0 overscroll-contain [scrollbar-width:thin] ${zoom > 1 ? "overflow-auto" : "overflow-hidden"}`}
      >
        <div
          ref={boardRef}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onClick={clickBoard}
          className={`relative select-none overflow-hidden [-webkit-touch-callout:none] ${tool === "text" ? "cursor-text" : "cursor-crosshair"}`}
          style={{
            width: `${zoom * 100}%`,
            aspectRatio: `${BOARD_W} / ${BOARD_H}`,
            containerType: "inline-size",
            touchAction: tool !== "text" ? "none" : zoom > 1 ? "pan-x pan-y" : "pan-y",
          }}
        >
          <svg
            viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
            className="pointer-events-none absolute inset-0 h-full w-full"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <Strokes strokes={content.strokes} />
            {live && <path d={strokePath(live)} strokeWidth={STROKE_WIDTH[color] * size} className={boardColorClass[color]} />}
          </svg>

          {content.texts.map((item) => {
            if (item.id === editing?.id) return null;
            const at = drag?.id === item.id ? drag : item;
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={tool === "pen" ? -1 : 0}
                onPointerDown={(e) => textDown(e, item)}
                onPointerMove={textMove}
                onPointerUp={textUp}
                onPointerCancel={textUp}
                onClick={(e) => {
                  e.stopPropagation();
                  if (afterPinch(e)) return;
                  if (editing) editorRef.current?.blur();
                  else clickText(item);
                }}
                onKeyDown={(e) => e.key === "Enter" && clickText(item)}
                className={`${textClass} touch-none whitespace-pre-wrap ${boardColorClass[item.color]} ${
                  tool === "pen" ? "pointer-events-none" : ""
                } ${drag?.id === item.id ? "opacity-70" : ""}`}
                style={{ ...place(at.x, at.y), ...textStyle(item.size), maxWidth: `${((BOARD_W - at.x - TEXT_MARGIN) / BOARD_W) * 100}%` }}
              >
                {item.color === "red" ? (
                  <span
                    className="bg-stage box-decoration-clone text-on-stage"
                    style={{ boxShadow: `${MARKER_PAD}em 0 0 var(--color-stage), -${MARKER_PAD}em 0 0 var(--color-stage)` }}
                  >
                    {item.text}
                  </span>
                ) : (
                  item.text
                )}
              </div>
            );
          })}

          {editing && (
            <textarea
              ref={editorRef}
              rows={1}
              value={editing.text}
              maxLength={MAX_TEXT}
              aria-label={t.board.noteLabel}
              onChange={(e) => write(e.target)}
              onBlur={finishEditing}
              onKeyDown={(e) => e.key === "Escape" && editorRef.current?.blur()}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className={`${textClass} block resize-none select-text overflow-hidden rounded-none border-0 bg-transparent p-0 caret-stage shadow-[0_1px_0_0_var(--color-stage)] outline-none ${boardColorClass[editing.color]}`}
              style={{
                ...place(editing.x, editing.y),
                ...textStyle(editing.size),
                width: `${((BOARD_W - editing.x - TEXT_MARGIN) / BOARD_W) * 100}%`,
              }}
            />
          )}
        </div>
      </div>

      {empty && (
        <div className="pointer-events-none absolute inset-x-0 top-[38%] px-8 text-center text-stage/60">
          <p className="font-display text-[26px] italic leading-tight">{tool === "pen" ? t.board.hintPen : t.board.hint}</p>
          <p className="mt-2 text-balance text-[13px]">{t.board.hintZoom}</p>
        </div>
      )}
    </div>
  );
}
