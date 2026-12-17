"use client";
// Eine Whiteboard-Seite (A4 hochkant) zum Schreiben und Malen.
// - "text": auf eine freie Stelle tippen → dort schreiben; Text antippen → ändern, ziehen → verschieben
// - "pen": mit dem Finger (oder der Maus) malen
// - "eraser": über Striche wischen oder Text antippen → weg
// Alle Positionen stehen in Board-Einheiten (1000 × 1414), damit es auf jedem Gerät und
// in der PDF gleich aussieht. Die Schriftgröße hängt deshalb an der Breite des Boards (cqw).

import { memo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { flushSync } from "react-dom";
import { BOARD_H, BOARD_W, MARKER_PAD, STROKE_WIDTH, TEXT_LINE, TEXT_MARGIN, TEXT_SIZE, strokePath } from "@/lib/boardPdf";
import type { BoardColor, BoardContent, BoardStroke, BoardText } from "@/lib/docs";
import { t } from "@/messages/en";

export type BoardTool = "text" | "pen" | "eraser";

/** Farbe der Stifte; "red" ist der Marker (siehe boardPdf.ts). Das Board ist immer weiß, also in beiden Modi gleich. */
const boardColorClass: Record<BoardColor, string> = { ink: "text-stage", gold: "text-leaf-dark", red: "text-stage" };

const MAX_TEXT = 800;
const ERASER_RADIUS = 26;
const textStyle = { fontSize: `${TEXT_SIZE / 10}cqw`, lineHeight: TEXT_LINE };

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);
const place = (x: number, y: number) => ({ left: `${(x / BOARD_W) * 100}%`, top: `${(y / BOARD_H) * 100}%` });

/** Striche neu zu zeichnen kostet Zeit – nur, wenn sich wirklich einer geändert hat. */
const Strokes = memo(function Strokes({ strokes }: { strokes: BoardStroke[] }) {
  return strokes.map((s) => (
    <path key={s.id} d={strokePath(s.points)} strokeWidth={STROKE_WIDTH[s.color]} className={boardColorClass[s.color]} />
  ));
});

/** Berührt der Radierer (kleiner Kreis) diesen Strich? */
function touches(stroke: BoardStroke, x: number, y: number): boolean {
  const p = stroke.points;
  for (let i = 0; i < p.length; i += 2) {
    const ax = p[i];
    const ay = p[i + 1];
    const bx = p[i + 2] ?? ax;
    const by = p[i + 3] ?? ay;
    const len = (bx - ax) ** 2 + (by - ay) ** 2;
    const k = len === 0 ? 0 : clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len, 0, 1);
    if (Math.hypot(x - ax - k * (bx - ax), y - ay - k * (by - ay)) <= ERASER_RADIUS) return true;
  }
  return false;
}

export function BoardCanvas({
  content,
  tool,
  color,
  onChange,
}: {
  content: BoardContent;
  tool: BoardTool;
  color: BoardColor;
  /** Neuer Inhalt. step = false: gehört noch zur selben Bewegung (kein eigener "Undo"-Schritt). */
  onChange: (next: BoardContent, step: boolean) => void;
}) {
  const boardRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [live, setLive] = useState<number[] | null>(null);
  const [editing, setEditing] = useState<BoardText | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  // Was der Finger gerade macht (nur einer gleichzeitig).
  const gesture = useRef<{ pointer: number; points: number[]; content: BoardContent; erased: boolean } | null>(null);
  const dragStart = useRef<{ id: string; dx: number; dy: number; startX: number; startY: number; moved: boolean } | null>(null);
  const wasEditing = useRef(false);
  const justDragged = useRef(false);
  const editStep = useRef(true); // Erste Änderung beim Schreiben = ein eigener "Undo"-Schritt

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
    const strokes = g.content.strokes.filter((s) => !touches(s, x, y));
    if (strokes.length === g.content.strokes.length) return;
    g.content = { ...g.content, strokes };
    onChange(g.content, !g.erased);
    g.erased = true;
  }

  function down(e: ReactPointerEvent) {
    wasEditing.current = editing !== null;
    if (tool === "text" || gesture.current || e.button !== 0) return;
    const { x, y } = position(e);
    gesture.current = { pointer: e.pointerId, points: [Math.round(x), Math.round(y)], content, erased: false };
    boardRef.current!.setPointerCapture(e.pointerId);
    if (tool === "pen") setLive(gesture.current.points);
    else erase(x, y);
  }

  function move(e: ReactPointerEvent) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    if (tool === "eraser") {
      const { x, y } = position(e);
      return erase(x, y);
    }
    const native = e.nativeEvent;
    const events = native.getCoalescedEvents?.() ?? [];
    for (const point of events.length > 0 ? events : [native]) {
      const { x, y } = position(point);
      const p = g.points;
      if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) < 4) continue;
      g.points = [...p, Math.round(x), Math.round(y)];
    }
    setLive(g.points);
  }

  function up(e: ReactPointerEvent) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    gesture.current = null;
    if (tool !== "pen") return;
    setLive(null);
    onChange({ ...content, strokes: [...content.strokes, { id: crypto.randomUUID(), color, points: g.points }] }, true);
  }

  // ---------- Schreiben ----------

  /** Schreibfeld öffnen. flushSync + focus direkt im Tipp, sonst öffnet das iPhone keine Tastatur. */
  function edit(item: BoardText) {
    editStep.current = true;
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

  function clickBoard(e: { clientX: number; clientY: number }) {
    if (tool !== "text") return;
    // Erster Tipp daneben schließt nur das Schreibfeld, erst der nächste fängt neu an.
    if (wasEditing.current) {
      editorRef.current?.blur();
      return;
    }
    const { x, y } = position(e);
    edit({
      id: crypto.randomUUID(),
      x: Math.round(clamp(x, TEXT_MARGIN, BOARD_W - 300)),
      y: Math.round(clamp(y - (TEXT_SIZE * TEXT_LINE) / 2, 16, BOARD_H - 90)),
      text: "",
      color,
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
    if (tool !== "text" || e.button !== 0) return;
    const { x, y } = position(e);
    dragStart.current = { id: item.id, dx: x - item.x, dy: y - item.y, startX: e.clientX, startY: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function textMove(e: ReactPointerEvent) {
    const d = dragStart.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 8) return;
    d.moved = true;
    const { x, y } = position(e);
    setDrag({
      id: d.id,
      x: Math.round(clamp(x - d.dx, 0, BOARD_W - 150)),
      y: Math.round(clamp(y - d.dy, 0, BOARD_H - 80)),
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

  const empty = content.texts.length === 0 && content.strokes.length === 0 && !editing && !live;
  const textClass = "absolute font-display [overflow-wrap:anywhere]";

  return (
    <div
      ref={boardRef}
      data-testid="board"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClick={clickBoard}
      className={`relative w-full select-none board-surface overflow-hidden text-stage [-webkit-touch-callout:none] ${tool === "text" ? "cursor-text" : "cursor-crosshair"}`}
      style={{ aspectRatio: `${BOARD_W} / ${BOARD_H}`, containerType: "inline-size", touchAction: tool === "text" ? "pan-y" : "none" }}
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
        {live && <path d={strokePath(live)} strokeWidth={STROKE_WIDTH[color]} className={boardColorClass[color]} />}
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
              if (editing) editorRef.current?.blur();
              else clickText(item);
            }}
            onKeyDown={(e) => e.key === "Enter" && clickText(item)}
            className={`${textClass} touch-none whitespace-pre-wrap ${boardColorClass[item.color]} ${
              tool === "pen" ? "pointer-events-none" : ""
            } ${drag?.id === item.id ? "opacity-70" : ""}`}
            style={{ ...place(at.x, at.y), ...textStyle, maxWidth: `${((BOARD_W - at.x - TEXT_MARGIN) / BOARD_W) * 100}%` }}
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
          style={{ ...place(editing.x, editing.y), ...textStyle, width: `${((BOARD_W - editing.x - TEXT_MARGIN) / BOARD_W) * 100}%` }}
        />
      )}

      {empty && (
        <p className="pointer-events-none absolute inset-x-0 top-[38%] px-8 text-center font-display text-[26px] italic text-stage/50">
          {tool === "pen" ? t.board.hintPen : t.board.hint}
        </p>
      )}
    </div>
  );
}
