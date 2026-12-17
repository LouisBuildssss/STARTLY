"use client";
// Das Whiteboard zum Schreiben und Malen – ohne Rand, in alle Richtungen.
// - "text": auf eine freie Stelle tippen → dort schreiben; Text antippen → ändern, ziehen → verschieben;
//   auf einer freien Stelle ziehen → das ganze Board verschieben
// - "pen": mit dem Finger (oder der Maus) malen
// - "eraser": über Striche wischen oder Text antippen → weg
// - zwei Finger (oder Strg + Mausrad): zoomen und verschieben. Was man schreibt, ist auf dem
//   Bildschirm immer gleich groß – reingezoomt wird es auf dem Board also kleiner, rausgezoomt größer.
// Alle Positionen stehen in Board-Einheiten (siehe boardView.ts), damit es auf jedem Gerät und in der
// PDF gleich aussieht. "--u" ist eine Board-Einheit auf dem Bildschirm; sie hängt am Rahmen (cqw) und am Zoom.

import {
  memo,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from "react";
import { flushSync } from "react-dom";
import { MARKER_PAD } from "@/lib/boardPdf";
import {
  BOARD_H,
  BOARD_W,
  MAX_ZOOM,
  STROKE_WIDTH,
  TEXT_LINE,
  TEXT_MARGIN,
  TEXT_SIZE,
  frame,
  isHome,
  minZoom,
  overlaps,
  overview,
  showsAnything,
  strokePath,
  textBox,
  textWidth,
  viewBox,
  zoomAround,
  type Camera,
} from "@/lib/boardView";
import type { BoardColor, BoardContent, BoardStroke, BoardText } from "@/lib/docs";
import { t } from "@/messages/en";

export type BoardTool = "text" | "pen" | "eraser";

export type BoardHandle = {
  /** Eine Stufe näher (1) oder weiter weg (-1). */
  step: (direction: 1 | -1) => void;
  /** Alles zeigen, was auf dem Board steht. Ist schon alles im Bild: zurück auf 100 %. */
  showAll: () => void;
  /** Den Text, der gerade geschrieben wird, umfärben oder größer/kleiner machen. */
  restyle: (look: { color?: BoardColor; factor?: number }) => void;
};

type Point = { x: number; y: number };

/** Ein Finger (oder die Maus) im Schreib-Modus: verschiebt einen Text oder das ganze Board. */
type Grab = {
  pointer: number;
  start: Point;
  last: Point;
  moved: boolean;
  text: { item: BoardText; dx: number; dy: number } | null;
  /** Auf der ersten Seite scrollt ein Wischen zuerst die App, falls sie nicht ganz auf den Bildschirm passt. */
  page: boolean;
  /** Senkrecht angefangen → dabei nicht seitlich verrutschen. */
  upright: boolean;
  trail: { x: number; y: number; time: number }[];
};

/** Farbe der Stifte; "red" ist der Marker (siehe boardView.ts). Das Board ist immer weiß, also in beiden Modi gleich. */
const boardColorClass: Record<BoardColor, string> = { ink: "text-stage", gold: "text-leaf-dark", red: "text-stage" };

const MAX_TEXT = 800;
const ERASER_RADIUS = 26;
const MIN_FONT_PX = 16; // kleiner, und das iPhone vergrößert beim Schreiben die ganze App
const READABLE_PX = 11; // kleiner: ein Tipp holt den Text erst heran, statt ihn zu ändern
const MOVE_PX = 8; // ab hier ist es kein Tipp mehr
const ZOOM_STEP = 1.6;
const MAX_SPEED = 1.6; // Pixel pro Millisekunde – ein Wisch rollt höchstens etwa einen Bildschirm weit
const NEAR_PX = 14; // so weit daneben darf man bei winzigen Texten tippen

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);
const u = (n: number) => `calc(var(--u) * ${n})`;
const textClass = "absolute font-display [overflow-wrap:anywhere]";
const textStyle = (item: BoardText): CSSProperties => ({
  left: u(item.x),
  top: u(item.y),
  fontSize: u(TEXT_SIZE * (item.size ?? 1)),
  lineHeight: TEXT_LINE,
});
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Striche neu zu zeichnen kostet Zeit – nur, wenn sich wirklich einer geändert hat. */
const Strokes = memo(function Strokes({ strokes }: { strokes: BoardStroke[] }) {
  return strokes.map((s) => (
    <path key={s.id} d={strokePath(s.points)} strokeWidth={STROKE_WIDTH[s.color] * (s.size ?? 1)} className={boardColorClass[s.color]} />
  ));
});

/** Alle Texte bis auf den, der gerade geschrieben wird. Getippt und gezogen wird in BoardCanvas (über data-text). */
const Texts = memo(function Texts({
  texts,
  hidden,
  drag,
  tool,
}: {
  texts: BoardText[];
  hidden?: string;
  drag: BoardText | null;
  tool: BoardTool;
}) {
  return texts.map((saved) => {
    if (saved.id === hidden) return null;
    const item = drag?.id === saved.id ? drag : saved;
    return (
      <div
        key={item.id}
        data-text={item.id}
        role="button"
        tabIndex={tool === "pen" ? -1 : 0}
        className={`${textClass} w-max whitespace-pre-wrap ${boardColorClass[item.color]} ${tool === "pen" ? "pointer-events-none" : ""} ${
          item === drag ? "opacity-70" : ""
        }`}
        style={{ ...textStyle(item), maxWidth: u(textWidth(item)) }}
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
  });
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

/** Wie viele Pixel kann die App in diese Richtung noch scrollen? (dy < 0 = Finger nach oben) */
function pageRoom(dy: number): number {
  const room = dy < 0 ? document.documentElement.scrollHeight - window.innerHeight - window.scrollY : window.scrollY;
  return room < 1 ? 0 : room;
}

/** Scrollt die App mit dem Finger. Gibt zurück, was vom Weg übrig ist. */
function scrollPage(dy: number): number {
  const part = Math.sign(dy) * Math.min(Math.abs(dy), pageRoom(dy));
  if (part !== 0) window.scrollBy({ top: -part, behavior: "instant" });
  return dy - part;
}

export function BoardCanvas({
  ref,
  content,
  tool,
  color,
  factor,
  camera,
  onCamera,
  onChange,
}: {
  ref?: Ref<BoardHandle>;
  content: BoardContent;
  tool: BoardTool;
  color: BoardColor;
  /** Gewählte Größe, wie man sie auf dem Bildschirm sieht (1 = normal). */
  factor: number;
  camera: Camera;
  onCamera: (camera: Camera) => void;
  /** Neuer Inhalt. step = false: gehört noch zur selben Bewegung (kein eigener "Undo"-Schritt). */
  onChange: (next: BoardContent, step: boolean) => void;
}) {
  const viewRef = useRef<HTMLDivElement>(null); // die weiße Fläche im Rahmen
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [live, setLive] = useState<number[] | null>(null);
  const [editing, setEditing] = useState<BoardText | null>(null);
  const [drag, setDrag] = useState<BoardText | null>(null);
  const [moving, setMoving] = useState(false);
  // Was der Finger gerade macht (nur eins gleichzeitig).
  const gesture = useRef<{ pointer: number; points: number[]; content: BoardContent; erased: boolean } | null>(null);
  const grab = useRef<Grab | null>(null);
  const pinch = useRef<{ distance: number; zoom: number; point: Point } | null>(null);
  const pinchEnd = useRef(-1000);
  const pageWheel = useRef(-1000);
  const wasEditing = useRef(false);
  const justMoved = useRef(false);
  const editStep = useRef(true); // Erste Änderung beim Schreiben = ein eigener "Undo"-Schritt
  // Der Ausschnitt ändert sich oft schneller, als React zeichnet – gerechnet wird immer mit dem neuesten.
  const latest = useRef(camera);
  const goal = useRef<Camera | null>(null); // wohin die Kamera gerade gleitet
  const ticking = useRef(0);
  const calmDown = useRef(0);

  useLayoutEffect(() => {
    latest.current = camera;
  }, [camera]);

  /** Größe auf dem Board: reingezoomt kleiner, rausgezoomt größer. */
  const sizeFor = (f: number) => Math.round((f / camera.zoom) * 1000) / 1000;
  const size = sizeFor(factor);
  /** Reingezoomt feiner als ganze Einheiten, sonst wird kleine Handschrift eckig. */
  const snap = (n: number) => (camera.zoom > 1 ? Math.round(n * 10) / 10 : Math.round(n));

  // ---------- Verschieben und zoomen ----------

  const view = () => viewRef.current!.getBoundingClientRect();
  /** Pixel pro Board-Einheit. */
  const scale = () => (view().width / BOARD_W) * latest.current.zoom;

  function show(next: Camera) {
    latest.current = next;
    onCamera(next);
    setMoving(true);
    window.clearTimeout(calmDown.current);
    calmDown.current = window.setTimeout(() => setMoving(false), 250);
  }

  /** Hält die Bewegung an. Gibt zurück, ob überhaupt etwas in Bewegung war. */
  function halt(): boolean {
    const running = ticking.current !== 0;
    cancelAnimationFrame(ticking.current);
    ticking.current = 0;
    goal.current = null;
    return running;
  }

  /** Ruft "step" für jedes Bild auf, bis es false zurückgibt. */
  function animate(step: (ms: number) => boolean) {
    let last = performance.now();
    const tick = (now: number) => {
      const ms = clamp(now - last, 0, 40);
      last = now;
      if (step(ms)) ticking.current = requestAnimationFrame(tick);
      else {
        ticking.current = 0;
        goal.current = null;
      }
    };
    ticking.current = requestAnimationFrame(tick);
  }

  /** Sanft zu einem anderen Ausschnitt. Bleibt ein Punkt auf beiden gleich, steht er auch unterwegs still. */
  function glideTo(to: Camera) {
    halt();
    if (calm()) return show(to);
    const from = latest.current;
    const [a, b] = [1 / from.zoom, 1 / to.zoom];
    goal.current = to;
    let done = 0;
    animate((ms) => {
      done = Math.min(1, done + ms / 380);
      const eased = 1 - (1 - done) ** 3;
      const zoom = from.zoom * (to.zoom / from.zoom) ** eased;
      const way = Math.abs(a - b) < a / 1000 ? eased : (1 / zoom - a) / (b - a);
      show(done === 1 ? to : { zoom, x: from.x + (to.x - from.x) * way, y: from.y + (to.y - from.y) * way });
      return done < 1;
    });
  }

  /** Das Board mit dem Finger verschieben (Weg in Pixeln). */
  function panBy(dx: number, dy: number) {
    if (dx === 0 && dy === 0) return;
    const c = latest.current;
    show({ ...c, x: c.x - dx / scale(), y: c.y - dy / scale() });
  }

  /** Nach dem Loslassen rollt das Board noch etwas aus (Tempo in Pixeln pro Millisekunde) – aber nie von selbst ins Leere. */
  function coast(vx: number, vy: number) {
    let left = 1;
    animate((ms) => {
      left *= Math.exp(-ms / 320);
      const before = latest.current;
      panBy(vx * left * ms, vy * left * ms);
      if (showsAnything(content, before) && !showsAnything(content, latest.current)) {
        show(before);
        return false;
      }
      return Math.hypot(vx, vy) * left > 0.02;
    });
  }

  function step(direction: 1 | -1) {
    const from = goal.current ?? latest.current;
    let zoom = from.zoom * ZOOM_STEP ** direction;
    if ((from.zoom < 0.99 && zoom > 0.9) || (from.zoom > 1.01 && zoom < 1.1)) zoom = 1; // an 100 % nicht vorbeilaufen
    glideTo(zoomAround(from, clamp(zoom, minZoom(content), MAX_ZOOM)));
  }

  function showAll() {
    const all = overview(content);
    const c = latest.current;
    const there = Math.abs(c.zoom / all.zoom - 1) < 0.02 && Math.hypot(c.x - all.x, c.y - all.y) * c.zoom < 20;
    glideTo(there && !isHome(all) ? zoomAround(all, 1) : all);
  }

  /** Mitte (im Rahmen, in Board-Einheiten bei 100 %) und Abstand der zwei Finger. */
  function fingers(e: TouchEvent) {
    const [a, b] = [e.touches[0], e.touches[1]];
    const rect = view();
    const unit = rect.width / BOARD_W;
    return {
      at: { x: ((a.clientX + b.clientX) / 2 - rect.left) / unit, y: ((a.clientY + b.clientY) / 2 - rect.top) / unit },
      distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
    };
  }

  /** Zoomen, sodass die Stelle "point" des Boards am Punkt "at" des Rahmens liegt. */
  function zoomTo(zoom: number, at: Point, point: Point) {
    const next = clamp(zoom, minZoom(content), MAX_ZOOM);
    show({ zoom: next, x: point.x - at.x / next, y: point.y - at.y / next });
  }

  const pointAt = (at: Point): Point => ({
    x: latest.current.x + at.x / latest.current.zoom,
    y: latest.current.y + at.y / latest.current.zoom,
  });

  const onTouch = useEffectEvent((e: TouchEvent) => {
    if (e.touches.length < 2) {
      if (!pinch.current) return;
      pinch.current = null;
      pinchEnd.current = e.timeStamp;
      const { zoom } = latest.current;
      if (zoom > 0.93 && zoom < 1.08) glideTo(zoomAround(latest.current, 1));
      return;
    }
    if (e.cancelable) e.preventDefault();
    const { at, distance } = fingers(e);
    if (e.type === "touchmove" && pinch.current) {
      zoomTo((pinch.current.zoom * distance) / pinch.current.distance, at, pinch.current.point);
      return;
    }
    // Der zweite Finger ist da: Was der erste angefangen hat (Strich, Verschieben), zählt nicht.
    halt();
    gesture.current = null;
    grab.current = null;
    setLive(null);
    setDrag(null);
    pinch.current = { distance, zoom: latest.current.zoom, point: pointAt(at) };
  });

  // Computer: Strg + Mausrad bzw. zwei Finger auf dem Touchpad zoomt, ohne Strg verschiebt es.
  const onWheel = useEffectEvent((e: WheelEvent) => {
    const px = e.deltaMode === 1 ? 16 : 1;
    if (!e.ctrlKey) {
      // Auf der ersten Seite scrollt das Mausrad zuerst die App, bis sie am Ende ist.
      const scrolls = isHome(latest.current) && Math.abs(e.deltaY) >= Math.abs(e.deltaX) && pageRoom(-e.deltaY) > 0;
      if (scrolls || e.timeStamp - pageWheel.current < 250) {
        pageWheel.current = e.timeStamp;
        return;
      }
    }
    if (e.cancelable) e.preventDefault();
    halt();
    if (!e.ctrlKey) return panBy(-e.deltaX * px, -e.deltaY * px);
    const rect = view();
    const at = { x: ((e.clientX - rect.left) / rect.width) * BOARD_W, y: ((e.clientY - rect.top) / rect.width) * BOARD_W };
    zoomTo(latest.current.zoom * Math.exp(-clamp(e.deltaY * px, -60, 60) / 150), at, pointAt(at));
  });

  // Von Hand angemeldet, weil React diese Ereignisse "passiv" anmeldet (preventDefault ginge nicht).
  useEffect(() => {
    const element = viewRef.current!;
    const stop = new AbortController();
    const options = { passive: false, signal: stop.signal };
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) {
      element.addEventListener(type, (e) => onTouch(e), options);
    }
    element.addEventListener("wheel", (e) => onWheel(e), options);
    return () => {
      stop.abort();
      cancelAnimationFrame(ticking.current);
      window.clearTimeout(calmDown.current);
    };
  }, []);

  /** Wo auf dem Board? (Der Stift kann den Rahmen nicht verlassen.) */
  function position(e: { clientX: number; clientY: number }): Point {
    const rect = view();
    const c = latest.current;
    return {
      x: c.x + (clamp((e.clientX - rect.left) / rect.width, 0, 1) * BOARD_W) / c.zoom,
      y: c.y + (clamp((e.clientY - rect.top) / rect.height, 0, 1) * BOARD_H) / c.zoom,
    };
  }

  const textAt = (target: EventTarget) => {
    const id = (target as Element).closest<HTMLElement>("[data-text]")?.dataset.text;
    return content.texts.find((x) => x.id === id);
  };
  const fontPx = (item: BoardText) => TEXT_SIZE * (item.size ?? 1) * scale();

  // ---------- Finger und Maus ----------

  function down(e: ReactPointerEvent) {
    const active = gesture.current ?? grab.current;
    if (pinch.current || e.button !== 0 || (active && active.pointer !== e.pointerId)) return;
    wasEditing.current = editing !== null;
    justMoved.current = halt(); // rollt das Board noch, hält der Tipp es nur an
    const at = position(e);
    if (tool === "text") {
      const item = textAt(e.target);
      const finger = { x: e.clientX, y: e.clientY };
      grab.current = {
        pointer: e.pointerId,
        start: finger,
        last: finger,
        moved: false,
        // Was man kaum lesen kann, verschiebt man nicht aus Versehen – dann bewegt sich das Board.
        text: item && fontPx(item) >= READABLE_PX ? { item, dx: at.x - item.x, dy: at.y - item.y } : null,
        page: isHome(latest.current) && pageRoom(-1) + pageRoom(1) > 0,
        upright: false,
        trail: [],
      };
      return;
    }
    gesture.current = { pointer: e.pointerId, points: [snap(at.x), snap(at.y)], content, erased: false };
    // Radiert wird erst beim Wischen oder Loslassen – vielleicht kommt noch ein zweiter Finger zum Zoomen.
    if (tool === "pen") {
      viewRef.current!.setPointerCapture(e.pointerId);
      setLive(gesture.current.points);
    }
  }

  function move(e: ReactPointerEvent) {
    const active = gesture.current ?? grab.current;
    if (!active || active.pointer !== e.pointerId) return;
    if (e.buttons === 0) return up(e); // Maus neben dem Board losgelassen
    if (gesture.current) draw(e);
    else pull(e);
  }

  function up(e: ReactPointerEvent) {
    const g = gesture.current;
    if (g?.pointer === e.pointerId) {
      if (tool === "eraser" && !g.erased) erase(g.points[0], g.points[1]);
      gesture.current = null;
      if (tool !== "pen") return;
      setLive(null);
      onChange({ ...content, strokes: [...content.strokes, { id: crypto.randomUUID(), color, points: g.points, size }] }, true);
      return;
    }
    const p = grab.current;
    if (p?.pointer !== e.pointerId) return;
    grab.current = null;
    if (!p.moved) return;
    justMoved.current = true;
    if (drag) {
      onChange({ ...content, texts: content.texts.map((x) => (x.id === drag.id ? drag : x)) }, true);
      setDrag(null);
      return;
    }
    const trail = p.trail.filter((x) => e.timeStamp - x.time < 90);
    if (e.type !== "pointerup" || trail.length < 2 || calm()) return;
    const [first, last] = [trail[0], trail[trail.length - 1]];
    const way = { x: last.x - first.x, y: last.y - first.y };
    const speed = Math.hypot(way.x, way.y) / Math.max(8, last.time - first.time);
    if (speed < 0.15) return;
    const brake = Math.min(1, MAX_SPEED / speed) / Math.max(8, last.time - first.time);
    coast(way.x * brake, way.y * brake);
  }

  /** Schreib-Modus: einen Text oder das ganze Board mit dem Finger ziehen. */
  function pull(e: ReactPointerEvent) {
    const p = grab.current!;
    const finger = { x: e.clientX, y: e.clientY };
    if (!p.moved) {
      // Erst ab ein paar Pixeln, damit ein normaler Tipp ein Tipp bleibt.
      const way = { x: finger.x - p.start.x, y: finger.y - p.start.y };
      if (Math.hypot(way.x, way.y) < MOVE_PX) return;
      p.moved = true;
      p.upright = p.page && Math.abs(way.y) > Math.abs(way.x);
      p.last = finger;
      viewRef.current!.setPointerCapture(e.pointerId);
    }
    if (p.text) {
      const { item, dx, dy } = p.text;
      const at = position(e);
      const x = snap(at.x - dx);
      // Nach links gezogen hat der Text mehr Platz: Dann darf er breiter werden (nie schmaler).
      const seen = viewBox(latest.current);
      const room = Math.min(seen.x + seen.w - x - TEXT_MARGIN / latest.current.zoom, (BOARD_W - 2 * TEXT_MARGIN) * (item.size ?? 1));
      setDrag({ ...item, x, y: snap(at.y - dy), width: Math.round(Math.max(textWidth(item), room)) });
      return;
    }
    const dx = p.upright ? 0 : finger.x - p.last.x;
    const dy = p.page ? scrollPage(finger.y - p.last.y) : finger.y - p.last.y;
    p.last = finger;
    const before = p.trail[p.trail.length - 1] ?? { x: 0, y: 0 };
    p.trail = [...p.trail.filter((x) => e.timeStamp - x.time < 90), { x: before.x + dx, y: before.y + dy, time: e.timeStamp }];
    panBy(dx, dy);
  }

  function draw(e: ReactPointerEvent) {
    const g = gesture.current!;
    if (tool === "eraser") {
      // Auch zwischen zwei Meldungen wischen – bei schnellen Bewegungen liegen sie weit auseinander.
      const [fromX, fromY] = g.points;
      const { x, y } = position(e);
      const steps = Math.ceil(Math.hypot(x - fromX, y - fromY) / ((ERASER_RADIUS * factor) / camera.zoom)) || 1;
      for (let i = 0; i <= steps; i++) erase(fromX + ((x - fromX) * i) / steps, fromY + ((y - fromY) * i) / steps);
      g.points = [x, y];
      return;
    }
    const native = e.nativeEvent;
    const events = native.getCoalescedEvents?.() ?? [];
    for (const point of events.length > 0 ? events : [native]) {
      const { x, y } = position(point);
      const p = g.points;
      if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) < 4 / camera.zoom) continue;
      g.points = [...p, snap(x), snap(y)];
    }
    setLive(g.points);
  }

  function erase(x: number, y: number) {
    const g = gesture.current!;
    const strokes = g.content.strokes.filter((s) => !touches(s, x, y, (ERASER_RADIUS * factor) / camera.zoom));
    if (strokes.length === g.content.strokes.length) return;
    g.content = { ...g.content, strokes };
    onChange(g.content, !g.erased);
    g.erased = true;
  }

  function click(e: MouseEvent) {
    // Nach dem Zoomen und Verschieben melden manche Geräte noch einen Tipp – der zählt nicht.
    if (justMoved.current || e.timeStamp - pinchEnd.current < 350) {
      justMoved.current = false;
      return;
    }
    // Erster Tipp daneben schließt nur das Schreibfeld, erst der nächste fängt neu an.
    if (wasEditing.current) {
      editorRef.current?.blur();
      return;
    }
    const at = position(e);
    const item = textAt(e.target) ?? (tool === "text" ? tinyTextNear(at) : undefined);
    if (item) tapText(item);
    else if (tool === "text") startText(at);
  }

  /** Winzige Texte trifft man mit dem Finger kaum – knapp daneben zählt auch. */
  function tinyTextNear(at: Point) {
    const near = NEAR_PX / scale();
    const finger = { x: at.x - near, y: at.y - near, w: 2 * near, h: 2 * near };
    return content.texts.find((item) => fontPx(item) < READABLE_PX && overlaps(textBox(item), finger));
  }

  function tapText(item: BoardText) {
    if (tool === "eraser") onChange({ ...content, texts: content.texts.filter((x) => x.id !== item.id) }, true);
    else if (tool === "text" && fontPx(item) < READABLE_PX) approach(item);
    else if (tool === "text") edit(item);
  }

  /** Einen winzigen Text heranholen: ganz ins Bild, auf jeden Fall aber so nah, dass man ihn lesen (und dann ändern) kann. */
  function approach(item: BoardText) {
    const whole = frame(textBox(item), 1 / (item.size ?? 1));
    const zoom = (MIN_FONT_PX + 0.5) / (fontPx(item) / latest.current.zoom);
    if (whole.zoom >= zoom) return glideTo(whole);
    glideTo({ zoom, x: item.x - TEXT_MARGIN / zoom, y: item.y - BOARD_H / zoom / 3 });
  }

  function press(e: KeyboardEvent) {
    const item = e.key === "Enter" && textAt(e.target);
    if (item) tapText(item);
  }

  // ---------- Schreiben ----------

  function startText({ x, y }: Point) {
    const seen = viewBox(latest.current);
    const margin = TEXT_MARGIN / latest.current.zoom;
    const right = seen.x + seen.w;
    const left = snap(clamp(x, seen.x + margin, Math.max(seen.x + margin, right - 300 * size)));
    const line = TEXT_SIZE * size * TEXT_LINE;
    edit({
      id: crypto.randomUUID(),
      x: left,
      y: snap(clamp(y - line / 2, seen.y + margin / 2, seen.y + seen.h - 90 * size)),
      text: "",
      color,
      size,
      width: Math.round(right - left - margin), // umbrechen, wo gerade der Rand des Bildschirms ist
    });
  }

  /** Schreibfeld öffnen. flushSync + focus direkt im Tipp, sonst öffnet das iPhone keine Tastatur. */
  function edit(item: BoardText) {
    halt();
    editStep.current = true;
    const c = latest.current;
    const font = (view().width / BOARD_W) * TEXT_SIZE * (item.size ?? 1); // in Pixeln, bei 100 %
    // Lesbar groß und trotzdem ganz im Bild. Passt beides nicht (kleiner Text in einer langen Zeile), bricht er früher um.
    const smallest = (MIN_FONT_PX + 0.5) / font;
    const width = Math.min(textWidth(item), Math.round((BOARD_W - TEXT_MARGIN) / Math.min(smallest, c.zoom)));
    let zoom = c.zoom;
    if (font * zoom < MIN_FONT_PX) zoom = smallest;
    else if (width * zoom > BOARD_W - TEXT_MARGIN + 1) zoom = Math.min(zoom, Math.max((BOARD_W - TEXT_MARGIN) / width, smallest));
    const shown = width * zoom > BOARD_W ? Math.round((BOARD_W - TEXT_MARGIN) / zoom) : width;
    // Im Rahmen bleibt der Text, wo er ist – nur so weit verschoben, dass man ihn ganz sieht.
    const height = textBox(item).h * zoom;
    const left = clamp((item.x - c.x) * c.zoom, 0, Math.max(0, BOARD_W - shown * zoom));
    const top = Math.min(Math.max((item.y - c.y) * c.zoom, 0), BOARD_H - height - 20);
    const next = { zoom, x: item.x - left / zoom, y: item.y - top / zoom };
    flushSync(() => {
      if (Math.abs(next.x - c.x) + Math.abs(next.y - c.y) + Math.abs(zoom - c.zoom) > 0.001) show(next);
      setEditing({ ...item, width: shown });
    });
    const field = editorRef.current;
    if (!field) return;
    fit(field);
    field.focus({ preventScroll: true });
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

  function write(field: HTMLTextAreaElement) {
    if (!editing) return;
    const next = { ...editing, text: field.value };
    setEditing(next);
    commit(next);
    fit(field);
  }

  function restyle(look: { color?: BoardColor; factor?: number }) {
    if (!editing) return;
    const next = { ...editing, color: look.color ?? editing.color, size: look.factor ? sizeFor(look.factor) : editing.size };
    flushSync(() => setEditing(next));
    if (editorRef.current) fit(editorRef.current);
    if (!next.text.trim()) return;
    editStep.current = true;
    commit(next);
  }

  /** Höhe ans Geschriebene anpassen. Schreibt man unten aus dem Bild heraus, rutscht das Board mit. */
  function fit(field: HTMLTextAreaElement) {
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
    const over = field.getBoundingClientRect().bottom + 6 - view().bottom;
    if (over > 0 && field.selectionEnd === field.value.length) panBy(0, -over);
  }

  useImperativeHandle(ref, () => ({ step, showAll, restyle }));

  const { x, y, zoom } = camera;
  const seen = viewBox(camera);
  const blank = content.texts.length === 0 && content.strokes.length === 0;
  const idle = !editing && !live && !moving;
  // Punkte in festem Abstand; beim Zoomen werden es von selbst doppelt oder halb so viele.
  const grid = 8 * 2 ** (Math.log2(zoom) - Math.floor(Math.log2(zoom)));

  return (
    <div
      data-testid="board"
      className="board-surface relative w-full overflow-hidden text-stage"
      style={{ aspectRatio: `${BOARD_W} / ${BOARD_H}` }}
    >
      {/* overflow-clip statt -hidden: Sonst verschiebt der Browser den Inhalt beim Schreiben auf eigene Faust. */}
      <div
        ref={viewRef}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={click}
        onKeyDown={press}
        className={`absolute inset-0 touch-none select-none overflow-clip [-webkit-touch-callout:none] ${tool === "text" ? "cursor-text" : "cursor-crosshair"}`}
        style={{ containerType: "inline-size" }}
      >
        {/* Nur während der Bewegung: feine Punkte, damit man auch auf der leeren Fläche sieht, wohin es geht. */}
        <div
          aria-hidden="true"
          className={`board-dots absolute inset-0 transition-opacity duration-300 ${moving ? "" : "opacity-0"}`}
          style={{ backgroundSize: `${grid}cqw ${grid}cqw`, backgroundPosition: `${(-x * zoom) / 10}cqw ${(-y * zoom) / 10}cqw` }}
        />
        <svg
          viewBox={`${seen.x} ${seen.y} ${seen.w} ${seen.h}`}
          preserveAspectRatio="xMinYMin meet"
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

        <div
          className="absolute left-0 top-0 [text-rendering:geometricPrecision]"
          style={{ "--u": `${zoom / 10}cqw`, transform: `translate(${u(-x)}, ${u(-y)})` } as CSSProperties}
        >
          <Texts texts={content.texts} hidden={editing?.id} drag={drag} tool={tool} />
          {editing && (
            <textarea
              ref={editorRef}
              rows={1}
              value={editing.text}
              maxLength={MAX_TEXT}
              aria-label={t.board.noteLabel}
              onChange={(e) => write(e.target)}
              onBlur={() => setEditing(null)}
              onKeyDown={(e) => e.key === "Escape" && editorRef.current?.blur()}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className={`${textClass} block max-w-none resize-none select-text overflow-hidden rounded-none border-0 bg-transparent p-0 caret-stage shadow-[0_1px_0_0_var(--color-stage)] outline-none ${boardColorClass[editing.color]}`}
              style={{ ...textStyle(editing), width: u(textWidth(editing)) }}
            />
          )}
        </div>
      </div>

      {blank && !editing && !live && (
        <div className="pointer-events-none absolute inset-x-0 top-[38%] px-8 text-center text-stage/60">
          <p className="font-display text-[26px] italic leading-tight">{tool === "pen" ? t.board.hintPen : t.board.hint}</p>
          <p className="mt-2 text-balance text-[15px]">{t.board.hintZoom}</p>
        </div>
      )}

      {/* Auf einer leeren Stelle gelandet: ein Tipp, und alles ist wieder da. */}
      {idle && !blank && !showsAnything(content, camera) && (
        <button
          type="button"
          data-ink
          onClick={showAll}
          className="absolute bottom-9 left-1/2 h-11 -translate-x-1/2 animate-[show_0.3s_both] whitespace-nowrap bg-stage px-5 text-[15px] font-semibold text-on-stage"
        >
          {t.board.back}
        </button>
      )}
    </div>
  );
}
