"use client";
// Spracheingabe über die eingebaute Spracherkennung des Browsers (Web Speech API).
// Chrome schickt den Ton dafür an Google, Safari an Apple (oder erkennt direkt auf dem
// Gerät) – Laurive selbst bekommt nur den fertigen Text.
// Auf dem iPhone ist das leider unzuverlässig (manchmal kommt einfach nichts an, vor allem
// unter iOS 27). Darum gibt es eine Zeitschaltuhr: Kommt nach ein paar Sekunden nichts,
// brechen wir ab und zeigen den Tipp mit der Diktier-Taste der Tastatur – die geht immer.
import { useCallback, useEffect, useRef, useState } from "react";
import { prepareMicrophone } from "@/lib/alarmSound";

type ResultList = ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { results: ResultList }) => void) | null;
  onspeechstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
};

/** Warum es nicht geklappt hat: kein Browser-Support, Mikrofon verboten, nichts angekommen. */
export type SpeechProblem = "unsupported" | "denied" | "silent";

function getRecognition(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Sprache des Handys (z. B. "de-DE"), nicht die der App – Louis und Freunde sprechen Deutsch. */
export function speechLang(): string {
  return (typeof navigator !== "undefined" && navigator.language) || "de-DE";
}

const SILENCE_MS = 7000; // so lange warten wir auf das erste Wort
const MAX_MS = 20000; // spätestens dann ist Schluss

export function useSpeech({ onPartial, onFinal }: { onPartial?: (text: string) => void; onFinal: (text: string) => void }) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<SpeechProblem | null>(null);
  const recRef = useRef<Recognition | null>(null);
  const callbacks = useRef({ onPartial, onFinal });
  useEffect(() => {
    callbacks.current = { onPartial, onFinal };
  });

  useEffect(() => () => recRef.current?.abort(), []);

  /** Startet das Zuhören. false = geht in diesem Browser nicht (dann Tastatur-Tipp zeigen). */
  const start = useCallback((): boolean => {
    setProblem(null);
    const Ctor = getRecognition();
    if (!Ctor) {
      setProblem("unsupported");
      return false;
    }
    prepareMicrophone();
    const rec = new Ctor();
    rec.lang = speechLang();
    rec.continuous = false; // hört nach einer kurzen Pause von selbst auf
    rec.interimResults = true; // Wörter erscheinen schon beim Sprechen
    rec.maxAlternatives = 1;

    let heard = false;
    let finalText = "";
    let latest = "";
    let done = false;
    const finish = (why: SpeechProblem | null) => {
      if (done) return;
      done = true;
      clearTimeout(silence);
      clearTimeout(max);
      recRef.current = null;
      setListening(false);
      const text = (finalText || latest).trim();
      if (text) callbacks.current.onFinal(text);
      else if (why) setProblem(why);
    };
    const silence = setTimeout(() => {
      if (heard) return;
      finish("silent"); // zuerst, damit das "aborted" vom Abbrechen den Tipp nicht verschluckt
      try {
        rec.abort();
      } catch {}
    }, SILENCE_MS);
    const max = setTimeout(() => {
      try {
        rec.stop();
      } catch {}
    }, MAX_MS);

    rec.onspeechstart = () => {
      heard = true;
    };
    rec.onresult = (e) => {
      heard = true;
      let fin = "";
      let interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) fin += r[0].transcript;
        else interim += r[0].transcript;
      }
      if (fin) finalText = fin;
      latest = `${fin}${interim}`.trim();
      if (latest) callbacks.current.onPartial?.(latest);
    };
    rec.onerror = (e) => {
      const err = e?.error;
      finish(err === "not-allowed" || err === "service-not-allowed" ? "denied" : err === "aborted" ? null : "silent");
    };
    rec.onend = () => finish(heard ? null : "silent");

    try {
      rec.start();
    } catch {
      finish("silent");
      return false;
    }
    recRef.current = rec;
    setListening(true);
    return true;
  }, []);

  /** Aufhören (das bisher Gesagte wird trotzdem übernommen). */
  const stop = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {}
  }, []);

  const clearProblem = useCallback(() => setProblem(null), []);

  return { listening, problem, start, stop, clearProblem };
}
