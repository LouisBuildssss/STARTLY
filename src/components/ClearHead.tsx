"use client";
// "Clear your head": ein Knopf, der sofort ein leeres Schreibfeld öffnet (ganzer Bildschirm, Tastatur geht mit auf).
// Aufschreiben ohne Nachdenken: keine Kategorie, keine Frage. Sortiert wird später auf /thoughts.

import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { createPortal, flushSync } from "react-dom";
import Link from "next/link";
import { useSession } from "@/components/AppShell";
import { AutoTextarea, Button, ErrorText, Icon, icons, keepFocus, taskInputBase } from "@/components/ui";
import { MAX_THOUGHT, addThought, readDraft, saveDraft } from "@/lib/thoughts";
import { useSpeech } from "@/lib/useSpeech";
import { t } from "@/messages/en";

export function ClearHeadButton({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  // Next.js hält verlassene Seiten im Hintergrund bereit – beim Zurückkommen soll das Feld zu sein.
  useEffect(() => () => setOpen(false), []);

  function start() {
    // Das iPhone öffnet die Tastatur nur, wenn das Feld noch während des Antippens ausgewählt wird.
    // Darum das Feld sofort zeichnen (flushSync) und nicht erst einen Moment später.
    flushSync(() => setOpen(true));
    const el = field.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }

  return (
    <>
      <Button variant="secondary" className={`whitespace-nowrap px-3! ${className}`} onClick={start}>
        <Icon d={icons.breeze} className="h-5 w-5 shrink-0" />
        {t.thoughts.open}
      </Button>
      {/* Direkt in <body>, damit das Feld wirklich den ganzen Bildschirm bekommt. */}
      {open && createPortal(<Capture field={field} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function Capture({ field, onClose }: { field: RefObject<HTMLTextAreaElement | null>; onClose: () => void }) {
  const { userId } = useSession();
  const [text, setText] = useState(() => readDraft(userId));
  const [saved, setSaved] = useState(0);
  const [failed, setFailed] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  // Beim Sprechen: der Text, der vorher schon dastand. null = Gehörtes nicht (mehr) übernehmen.
  const before = useRef<string | null>(null);

  function change(value: string) {
    setText(value);
    saveDraft(userId, value);
    setFailed(false);
  }

  function hear(heard: string) {
    if (before.current === null) return;
    change([before.current, heard].filter(Boolean).join(" ").slice(0, MAX_THOUGHT));
  }

  const speech = useSpeech({ onPartial: hear, onFinal: hear });

  function toggleMic() {
    if (speech.listening) return speech.stop();
    before.current = text.trim();
    if (!speech.start()) field.current?.focus(); // kein Support: Tastatur öffnen (dort ist ein Mikrofon)
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (text.trim()) {
      // Spricht man noch, gehört alles Weitere nicht mehr in das (gleich leere) Feld.
      before.current = null;
      speech.stop();
      if (!addThought(userId, text)) return setFailed(true);
      change("");
      setSaved((n) => n + 1);
    }
    field.current?.focus();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const hint = speech.listening
    ? t.thoughts.voiceHint
    : speech.problem === "denied"
      ? t.voice.denied
      : speech.problem === "silent"
        ? t.voice.silent
        : speech.problem === "unsupported"
          ? t.voice.keyboard
          : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.thoughts.open}
      className="calm-in fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-canvas text-ink"
    >
      {/* Alles steht oben, damit die Tastatur nichts verdeckt. */}
      <div className="mx-auto w-full max-w-md px-5 pb-10 pt-[calc(1rem+env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-[28px] leading-none">{t.thoughts.open}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="press -mr-3 flex h-11 w-11 shrink-0 items-center justify-center"
          >
            <Icon d="M6 6l12 12M18 6L6 18" className="h-[22px] w-[22px]" />
          </button>
        </div>

        <form ref={formRef} onSubmit={save} className="mt-3 space-y-4">
          <AutoTextarea
            textareaRef={field}
            value={text}
            onValue={(v) => {
              change(v);
              speech.clearProblem();
            }}
            onEnter={() => formRef.current?.requestSubmit()}
            placeholder={speech.listening ? t.voice.listening : saved > 0 ? t.thoughts.next : t.thoughts.placeholder}
            aria-label={t.thoughts.placeholder}
            maxLength={MAX_THOUGHT}
            enterKeyHint="done"
            className={`${taskInputBase} max-h-[30dvh] min-h-[96px] w-full overflow-y-auto`}
          />
          <div className="flex gap-2">
            <button
              type="button"
              data-ink=""
              onMouseDown={keepFocus}
              onClick={toggleMic}
              aria-label={speech.listening ? t.voice.stop : t.thoughts.speak}
              aria-pressed={speech.listening}
              className={`press flex h-[60px] w-[60px] shrink-0 items-center justify-center border ${
                speech.listening ? "mic-live border-leaf bg-leaf text-on-leaf" : "border-ink bg-canvas text-ink"
              }`}
            >
              <Icon d={icons.mic} className="h-6 w-6" />
            </button>
            <Button type="submit" size="lg" className="flex-1" disabled={!text.trim()} onMouseDown={keepFocus}>
              {t.thoughts.save}
            </Button>
          </div>
          {failed && <ErrorText>{t.thoughts.saveFailed}</ErrorText>}
        </form>

        <div className="mt-3 flex min-h-11 items-center justify-between gap-4 text-[15px]">
          <p role="status" className="text-ink-soft">
            {hint ??
              (saved > 0 && !text && (
                <span key={saved} className="calm-in flex items-center gap-1.5 text-leaf">
                  <Icon d={icons.check} className="h-4 w-4" />
                  {t.thoughts.saved}
                </span>
              ))}
          </p>
          <Link href="/thoughts" onClick={onClose} className="shrink-0 py-3 underline underline-offset-4">
            {t.thoughts.title}
          </Link>
        </div>
      </div>
    </div>
  );
}
