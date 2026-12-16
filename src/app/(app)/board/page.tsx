"use client";
// "Board": ein Whiteboard für alles, was einem einfällt – schreiben, malen, als PDF speichern.
// Speichert von selbst kurz nach jeder Änderung (pro Seite eine Zeile, siehe src/lib/docs.ts).

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "@/components/AppShell";
import { InkBlock } from "@/components/motion";
import { BoardCanvas, boardColorClass, type BoardTool } from "@/components/BoardCanvas";
import { Button, Display, ErrorText, Icon, Spinner, icons } from "@/components/ui";
import { boardPdf, shareOrDownload } from "@/lib/boardPdf";
import { deleteBoardPage, fetchBoardPages, saveBoardPage, type BoardColor, type BoardContent, type BoardPage } from "@/lib/docs";
import { todayKey } from "@/lib/time";
import { usePageData } from "@/lib/useOnForeground";
import { t } from "@/messages/en";

const SAVE_DELAY_MS = 700;
const RETRY_MS = 5000;
const MAX_UNDO = 60;

const newPage = (): BoardPage => ({ id: crypto.randomUUID(), order: Date.now(), texts: [], strokes: [] });
const isEmpty = (p: BoardContent) => p.texts.length === 0 && p.strokes.length === 0;

const tools: { id: BoardTool; label: string; icon: string }[] = [
  { id: "text", label: t.board.text, icon: icons.text },
  { id: "pen", label: t.board.pen, icon: icons.pen },
  { id: "eraser", label: t.board.eraser, icon: icons.eraser },
];
const colors: BoardColor[] = ["ink", "gold", "red"];

export default function BoardScreen() {
  const { profile } = useSession();
  const b = t.board;
  const [pages, setPages] = useState<BoardPage[] | null>(null);
  const [index, setIndex] = useState(0);
  const [tool, setTool] = useState<BoardTool>("text");
  const [color, setColor] = useState<BoardColor>("ink");
  const [undo, setUndo] = useState<BoardPage[]>([]);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLDivElement>(null);

  // Noch nicht gespeicherte Seiten (immer die neueste Fassung) – überlebt jedes Neuzeichnen.
  const unsaved = useRef(new Map<string, BoardPage>());
  const timer = useRef<number | undefined>(undefined);
  const busy = useRef(false);

  const flush = useCallback(async function run() {
    window.clearTimeout(timer.current);
    if (busy.current || unsaved.current.size === 0) return;
    busy.current = true;
    setStatus("saving");
    const batch = [...unsaved.current.values()];
    let failed = false;
    for (const page of batch) {
      try {
        await saveBoardPage(page);
        // Nur abhaken, wenn inzwischen nichts Neueres dazugekommen ist.
        if (unsaved.current.get(page.id) === page) unsaved.current.delete(page.id);
      } catch {
        failed = true;
      }
    }
    busy.current = false;
    setStatus(failed ? "failed" : unsaved.current.size > 0 ? "saving" : "saved");
    if (unsaved.current.size > 0) timer.current = window.setTimeout(run, failed ? RETRY_MS : SAVE_DELAY_MS);
  }, []);

  const load = useCallback(async () => {
    if (unsaved.current.size > 0 || busy.current) return; // eigene Änderungen gehen vor
    try {
      const list = await fetchBoardPages();
      if (unsaved.current.size > 0 || busy.current) return;
      // Eine frisch angelegte, noch leere Seite nicht verlieren, wenn die App kurz im Hintergrund war.
      setPages((old) => {
        const blank = old?.filter((p) => isEmpty(p) && !list.some((x) => x.id === p.id)) ?? [];
        const next = [...list, ...blank];
        return next.length > 0 ? next : [newPage()];
      });
      setError(null);
    } catch {
      setError(t.common.offline);
    }
  }, []);

  usePageData(load);

  // App verlassen oder Seite wechseln → sofort speichern.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      void flush();
    };
  }, [flush]);

  if (!pages) {
    return (
      <div className="space-y-4">
        <Display>{b.title}</Display>
        {error ? <ErrorText>{error}</ErrorText> : <Spinner />}
      </div>
    );
  }

  const current = Math.min(index, pages.length - 1);
  const page = pages[current];

  function put(next: BoardPage) {
    setPages((list) => list?.map((p) => (p.id === next.id ? next : p)) ?? null);
    unsaved.current.set(next.id, next);
    setStatus("saving");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, SAVE_DELAY_MS);
  }

  function change(content: BoardContent, step: boolean) {
    if (step) setUndo((list) => [...list.slice(1 - MAX_UNDO), page]);
    put({ ...page, ...content });
  }

  function undoLast() {
    const last = undo.findLast((p) => p.id === page.id);
    if (!last) return;
    setUndo((list) => list.filter((p) => p !== last));
    put(last);
  }

  function addPage() {
    setPages([...pages!, newPage()]);
    setIndex(pages!.length);
  }

  async function removePage() {
    if (!isEmpty(page) && !window.confirm(b.deleteConfirm)) return;
    unsaved.current.delete(page.id);
    try {
      await deleteBoardPage(page.id);
      const rest = pages!.filter((p) => p.id !== page.id);
      setPages(rest.length > 0 ? rest : [newPage()]);
      setIndex(Math.max(0, current - 1));
      setError(null);
    } catch {
      setError(t.common.error);
    }
  }

  async function savePdf() {
    setError(null);
    try {
      const font = getComputedStyle(titleRef.current!.firstElementChild!).fontFamily;
      const filled = pages!.filter((p) => !isEmpty(p));
      await shareOrDownload(boardPdf(filled, font, `laurive-board-${todayKey(profile.timezone)}.pdf`));
    } catch {
      setError(b.pdfFailed);
    }
  }

  const iconButton = "press flex h-11 w-11 shrink-0 items-center justify-center bg-canvas text-ink disabled:opacity-25";

  return (
    <div className="page space-y-4">
      <header className="flex items-end justify-between gap-3">
        <div ref={titleRef}>
          <Display>{b.title}</Display>
        </div>
        <div className="flex items-center gap-3">
          <span
            aria-live="polite"
            className={`text-right text-[12px] leading-tight ${status === "failed" ? "font-semibold text-ink" : "text-ink-faint"}`}
          >
            {status === "failed" ? b.notSaved : status === "saving" ? b.saving : status === "saved" ? b.saved : ""}
          </span>
          <Button size="sm" onClick={savePdf} disabled={pages.every(isEmpty)} aria-label={b.pdf}>
            <Icon d={icons.download} className="h-4 w-4" />
            {b.pdfShort}
          </Button>
        </div>
      </header>
      <p className="text-[14px] leading-snug text-ink-soft">{b.intro}</p>

      <ErrorText>{error}</ErrorText>

      {/* Werkzeuge | Farben | Rückgängig */}
      <div className="flex items-center justify-between border border-ink bg-canvas">
        <div className="relative isolate bg-canvas">
          <InkBlock index={tools.findIndex((x) => x.id === tool)} count={tools.length} />
          <div className="invert-layer flex">
            {tools.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-label={x.label}
                aria-pressed={tool === x.id}
                onClick={() => setTool(x.id)}
                className="press flex h-12 w-12 items-center justify-center"
              >
                <Icon d={x.icon} />
              </button>
            ))}
          </div>
          <InkBlock tint index={tools.findIndex((x) => x.id === tool)} count={tools.length} />
        </div>
        <div className={`flex transition-opacity ${tool === "eraser" ? "pointer-events-none opacity-30" : ""}`}>
          {colors.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={b.colors[c]}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className="press flex h-12 w-10 items-center justify-center text-ink"
            >
              <span
                className={`flex h-7 w-7 items-center justify-center border transition-colors duration-200 ${color === c ? "border-ink" : "border-transparent"}`}
              >
                {/* kurzer Strich, so dick und hell wie der Stift */}
                <span className={`w-4 -rotate-45 bg-current ${c === "red" ? "h-2" : "h-[2.5px]"} ${boardColorClass[c]}`} />
              </span>
            </button>
          ))}
        </div>
        <button type="button" aria-label={b.undo} onClick={undoLast} disabled={!undo.some((p) => p.id === page.id)} className={iconButton}>
          <Icon d={icons.undo} />
        </button>
      </div>

      <BoardCanvas key={page.id} content={page} tool={tool} color={color} onChange={change} />

      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label={b.deletePage}
          onClick={removePage}
          disabled={pages.length === 1 && isEmpty(page)}
          className={iconButton}
        >
          <Icon d={icons.trash} />
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={b.prevPage}
            onClick={() => setIndex(current - 1)}
            disabled={current === 0}
            className={iconButton}
          >
            <Icon d="M15 6l-6 6 6 6" />
          </button>
          <span className="min-w-[88px] text-center text-[13px] tabular-nums text-ink-soft">{b.page(current + 1, pages.length)}</span>
          <button
            type="button"
            aria-label={b.nextPage}
            onClick={() => setIndex(current + 1)}
            disabled={current === pages.length - 1}
            className={iconButton}
          >
            <Icon d="M9 6l6 6-6 6" />
          </button>
        </div>
        <button type="button" aria-label={b.newPage} onClick={addPage} disabled={isEmpty(pages[pages.length - 1])} className={iconButton}>
          <Icon d="M12 5v14M5 12h14" />
        </button>
      </div>
    </div>
  );
}
