"use client";
// Laurives eigener Alarm-Ton – direkt im Browser erzeugt (kein Sound-File nötig).
// Wichtig: Handys erlauben Töne erst, nachdem man einmal in die App getippt hat.
// Deshalb "entsperren" wir den Ton bei jeder Berührung (unlockAlarmSound).
// Auf dem iPhone sorgt audioSession "playback" dafür, dass der Alarm auch bei
// Lautlos-Schalter klingt – solange die App offen ist.

import { useSyncExternalStore } from "react";

let ctx: AudioContext | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AudioCtor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
    ctx = new AudioCtor();
    ctx.onstatechange = notify;
  }
  return ctx;
}

/** Bei jeder Berührung aufrufen: danach darf die App Töne abspielen. */
export function unlockAlarmSound() {
  const c = getContext();
  if (!c) return;
  if (c.state !== "running") void c.resume().catch(() => {});
  // Ein winziger stiller Ton weckt die Audio-Ausgabe auf älteren iPhones.
  const buffer = c.createBuffer(1, 1, 22050);
  const source = c.createBufferSource();
  source.buffer = buffer;
  source.connect(c.destination);
  source.start(0);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** true, sobald Töne erlaubt sind. */
export function useAlarmSoundReady(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => ctx?.state === "running",
    () => false,
  );
}

/** Startet den Alarm-Ton (aufsteigende Ton-Folge, alle 2 Sekunden). Gibt "Stopp" zurück. */
export function startAlarmSound(): () => void {
  const c = getContext();
  if (!c) return () => {};
  const notes = [784, 988, 1175, 1568]; // G – H – D – G, hell und eindringlich
  let stopped = false;

  const ring = () => {
    if (stopped) return;
    const t0 = c.currentTime + 0.03;
    for (let repeat = 0; repeat < 2; repeat++) {
      notes.forEach((frequency, i) => {
        const start = t0 + repeat * 0.7 + i * 0.12;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = "triangle";
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.7, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
        osc.connect(gain).connect(c.destination);
        osc.start(start);
        osc.stop(start + 0.26);
      });
    }
  };

  ring();
  const timer = window.setInterval(ring, 2000);
  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
}

/** Vibrieren im Alarm-Takt (nur Android – das iPhone erlaubt Web-Apps kein Vibrieren). */
export function startAlarmVibration(): () => void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return () => {};
  const buzz = () => navigator.vibrate([400, 150, 400, 150, 400]);
  buzz();
  const timer = window.setInterval(buzz, 2000);
  return () => {
    window.clearInterval(timer);
    navigator.vibrate(0);
  };
}
