"use client";
// Umfrage "Wie gefällt dir Laurive?": 1–5 Sterne und ein freies Feld für Wünsche.
// Beides freiwillig, eins von beiden reicht. Wird anonym gespeichert (/api/feedback).
// FeedbackPrompt zeigt die Umfrage EINMAL von selbst auf Today; in Settings kann man
// sie jederzeit öffnen.

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Button, ErrorText, Sheet, Toast, inputBase } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { t } from "@/messages/en";

const label = "mb-2 block text-[11px] font-medium uppercase tracking-[0.14em] text-accent-ink";

function Star({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
      <path
        d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"
        strokeWidth="1.5"
        strokeLinejoin="round"
        className={`transition-colors ${filled ? "fill-accent stroke-accent" : "fill-none stroke-ink-faint"}`}
      />
    </svg>
  );
}

export function FeedbackSheet({ onClose, onSent }: { onClose: () => void; onSent: () => void }) {
  const f = t.feedback;
  const [rating, setRating] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const empty = rating === null && message.trim() === "";

  async function send() {
    if (empty) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, message: message.trim() }),
      });
      if (!res.ok) throw new Error();
      onSent();
    } catch {
      setError(t.common.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open onClose={onClose} title={f.title}>
      <div className="space-y-5">
        <p className="text-[14px] leading-relaxed text-ink-soft">{f.intro}</p>

        <div>
          <span className={label}>{f.ratingLabel}</span>
          <div className="-ml-2 flex" role="radiogroup" aria-label={f.ratingLabel}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={f.star(n)}
                onClick={() => setRating(n)}
                className="flex h-12 w-12 items-center justify-center rounded-full transition-colors hover:bg-subtle"
              >
                <Star filled={rating !== null && n <= rating} />
              </button>
            ))}
          </div>
        </div>

        <label className="block">
          <span className={label}>{f.messageLabel}</span>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={1000}
            rows={4}
            placeholder={f.messagePlaceholder}
            className={`${inputBase} block w-full resize-none bg-card px-4 py-3 leading-relaxed`}
          />
        </label>
        <p className="text-[12px] text-ink-faint">{f.anonymous}</p>

        <ErrorText>{error}</ErrorText>
        <div className="space-y-1">
          <Button size="lg" className="w-full" disabled={busy || empty} onClick={send}>
            {f.send}
          </Button>
          <Button variant="ghost" className="w-full" onClick={onClose}>
            {f.skip}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

const ASKED_KEY = "laurive:feedback-asked:";
/** Neue Nutzer erst fragen, wenn sie die App ein paar Tage benutzt haben. */
const MIN_ACCOUNT_AGE_MS = 2 * 24 * 60 * 60 * 1000;

/**
 * Ploppt die Umfrage EINMAL pro Konto von selbst auf (auf Today, nach ein paar Sekunden).
 * Gemerkt in user_metadata.feedback_asked_at (gilt auf allen Geräten), zur Sicherheit
 * auch auf dem Gerät. "No thanks" oder Wegtippen schließt sie – sie kommt nicht wieder.
 * Zum Testen (nur außerhalb von Production): /today?askFeedback
 */
export function FeedbackPrompt({ userId, askedAt, createdAt }: { userId: string; askedAt: string | null; createdAt: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (pathname !== "/today" || started.current) return;
    const forced = process.env.NODE_ENV !== "production" && new URLSearchParams(window.location.search).has("askFeedback");
    let askedHere = false;
    try {
      askedHere = window.localStorage.getItem(ASKED_KEY + userId) !== null;
    } catch {}
    const due = !askedAt && !askedHere && Date.now() - Date.parse(createdAt) > MIN_ACCOUNT_AGE_MS;
    if (!forced && !due) return;
    started.current = true;
    const timer = window.setTimeout(() => {
      setOpen(true);
      const now = new Date().toISOString();
      try {
        window.localStorage.setItem(ASKED_KEY + userId, now);
      } catch {}
      if (!forced) void createClient().auth.updateUser({ data: { feedback_asked_at: now } });
    }, 3000);
    return () => {
      window.clearTimeout(timer);
      started.current = false;
    };
  }, [pathname, userId, askedAt, createdAt]);

  return (
    <>
      {open && (
        <FeedbackSheet
          onClose={() => setOpen(false)}
          onSent={() => {
            setOpen(false);
            setToast(t.feedback.thanks);
          }}
        />
      )}
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  );
}
