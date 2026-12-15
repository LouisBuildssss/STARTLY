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
let alarmRinging = false;

/**
 * iPhone: "playback" = klingt auch bei Lautlos (für den Alarm),
 * "ambient" = hält sich an den Lautlos-Schalter (für kleine Töne beim Abhaken).
 */
function setAudioSession(type: "playback" | "ambient" | "auto") {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = type;
}

/**
 * Vor der Spracheingabe: zurück auf "auto", sonst darf das iPhone im Modus "ambient"
 * (nach dem Abhak-Ton) das Mikrofon evtl. nicht benutzen. Nicht, während der Alarm klingelt.
 */
export function prepareMicrophone() {
  if (!alarmRinging) setAudioSession("auto");
}

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AudioCtor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    setAudioSession("playback");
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

// ---------------------------------------------------------------------------
// Der Laurive-Ton: warme Glocken, die in D-Dur aufsteigen (wie eine kleine Fanfare),
// darunter ein weicher Akkord und Hall – edel, aber motivierend. Wird mit der Zeit lauter.
// ---------------------------------------------------------------------------

const D4 = 293.66;
const A4 = 440;
const D5 = 587.33;
const FS5 = 739.99;
const A5 = 880;
const D6 = 1174.66;
const FS6 = 1479.98;

/** Ein Durchgang dauert so lange, dann beginnt er von vorn. */
const PHRASE_SECONDS = 3.2;

/** Künstlicher Hall: Rauschen, das langsam leiser wird. */
function makeReverb(c: AudioContext): ConvolverNode {
  const seconds = 2.4;
  const length = Math.floor(c.sampleRate * seconds);
  const impulse = c.createBuffer(2, length, c.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
  }
  const convolver = c.createConvolver();
  convolver.buffer = impulse;
  return convolver;
}

/** Eine Glocke: Grundton plus leisere Obertöne, die unterschiedlich schnell verklingen. */
function bell(c: AudioContext, out: AudioNode, frequency: number, start: number, level: number, length = 1.6) {
  const partials: [number, number][] = [
    [1, 1],
    [2, 0.42],
    [3, 0.2],
    [4.18, 0.1],
  ];
  partials.forEach(([ratio, amp], i) => {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.value = frequency * ratio;
    if (i === 0) osc.detune.value = 3; // leichtes Schimmern
    const end = start + length / (1 + i * 0.8);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(level * amp, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(end + 0.05);
  });
}

/** Weicher Akkord darunter (langsam ein- und ausblenden). */
function pad(c: AudioContext, out: AudioNode, frequencies: number[], start: number, length: number, level: number) {
  for (const frequency of frequencies) {
    for (const type of ["sine", "triangle"] as const) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      const peak = type === "sine" ? level : level * 0.35;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
      osc.connect(gain).connect(out);
      osc.start(start);
      osc.stop(start + length + 0.05);
    }
  }
}

/** Ein Durchgang: D–F#–A–D aufsteigend, Akkord, dann noch höher A–D–F#. */
function phrase(c: AudioContext, out: AudioNode, t0: number) {
  bell(c, out, D5, t0, 0.32);
  bell(c, out, FS5, t0 + 0.14, 0.32);
  bell(c, out, A5, t0 + 0.28, 0.34);
  bell(c, out, D6, t0 + 0.42, 0.42, 2.2);
  pad(c, out, [D4, A4, FS5], t0 + 0.4, 2.4, 0.07);
  bell(c, out, A5, t0 + 1.15, 0.3);
  bell(c, out, D6, t0 + 1.29, 0.34);
  bell(c, out, FS6, t0 + 1.43, 0.4, 2.4);
}

/** Startet den Alarm-Ton (wiederholt sich, wird lauter). Gibt "Stopp" zurück. */
export function startAlarmSound(): () => void {
  const c = getContext();
  if (!c) return () => {};
  setAudioSession("playback");
  alarmRinging = true;

  // Alle Töne → Mischpult → Kompressor (macht es kräftig, ohne zu verzerren) → Lautstärke → Lautsprecher
  const bus = c.createGain();
  const reverb = makeReverb(c);
  const wet = c.createGain();
  wet.gain.value = 0.32;
  const compressor = c.createDynamicsCompressor();
  compressor.threshold.value = -22;
  compressor.knee.value = 12;
  compressor.ratio.value = 5;
  const volume = c.createGain();
  const now = c.currentTime;
  volume.gain.setValueAtTime(0.55, now);
  volume.gain.linearRampToValueAtTime(1, now + 20); // langsam lauter werden

  bus.connect(compressor);
  bus.connect(reverb).connect(wet).connect(compressor);
  compressor.connect(volume).connect(c.destination);

  let stopped = false;
  const ring = () => {
    if (!stopped) phrase(c, bus, c.currentTime + 0.05);
  };
  ring();
  const timer = window.setInterval(ring, PHRASE_SECONDS * 1000);

  return () => {
    if (stopped) return;
    stopped = true;
    alarmRinging = false;
    window.clearInterval(timer);
    const end = c.currentTime;
    volume.gain.cancelScheduledValues(end);
    volume.gain.setValueAtTime(volume.gain.value, end);
    volume.gain.linearRampToValueAtTime(0, end + 0.2);
    window.setTimeout(() => volume.disconnect(), 300);
  };
}

// ---------------------------------------------------------------------------
// Kleine Töne: "Pling" beim Abhaken, leises Ticken beim Zählen, kurze Fanfare am Ziel.
// Halten sich am iPhone an den Lautlos-Schalter (außer ein abgelaufener Timer, siehe playFinish).
// ---------------------------------------------------------------------------

/** Spielt kleine Töne über einen eigenen Ausgang mit etwas Hall. */
function playSmall(compose: (c: AudioContext, out: AudioNode, t0: number) => void, level: number, session: "ambient" | "playback" = "ambient") {
  const c = getContext();
  if (!c) return;
  if (!alarmRinging) setAudioSession(session);
  if (c.state !== "running") void c.resume().catch(() => {});
  const out = c.createGain();
  out.gain.value = level;
  const reverb = makeReverb(c);
  const wet = c.createGain();
  wet.gain.value = 0.18;
  out.connect(c.destination);
  out.connect(reverb).connect(wet).connect(c.destination);
  compose(c, out, c.currentTime + 0.02);
  window.setTimeout(() => {
    out.disconnect();
    wet.disconnect();
  }, 3500);
}

/** Kurzes, helles "Pling" (zwei Glöckchen) – beim Abhaken. */
export function playTick() {
  playSmall((c, out, t0) => {
    bell(c, out, A5 * 1.5, t0, 0.5, 0.5); // E6
    bell(c, out, D6 * 1.5, t0 + 0.07, 0.42, 0.8); // A6
  }, 0.35);
}

/** Leiser, kurzer Ton pro gezähltem Tipp – ohne Hall, damit er auch bei schnellem Tippen sofort kommt. */
export function playCount() {
  const c = getContext();
  if (!c) return;
  if (!alarmRinging) setAudioSession("ambient");
  if (c.state !== "running") void c.resume().catch(() => {});
  bell(c, c.destination, D5, c.currentTime + 0.005, 0.16, 0.22);
}

/** Ziel erreicht: kurze Fanfare. loud = klingt wie der Alarm auch bei Lautlos (abgelaufener Timer). */
export function playFinish(loud: boolean) {
  playSmall(
    (c, out, t0) => {
      bell(c, out, D5, t0, 0.4, 1);
      bell(c, out, FS5, t0 + 0.13, 0.4, 1);
      bell(c, out, A5, t0 + 0.26, 0.42, 1.2);
      bell(c, out, D6, t0 + 0.39, 0.5, 2.2);
    },
    loud ? 0.9 : 0.45,
    loud ? "playback" : "ambient",
  );
}

/** Ganz kurzes Antippen-Gefühl (nur Android – das iPhone erlaubt Web-Apps kein Vibrieren). */
export function tapVibration() {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(18);
}

/** Vibrieren im Alarm-Takt (nur Android – das iPhone erlaubt Web-Apps kein Vibrieren). */
export function startAlarmVibration(): () => void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return () => {};
  const buzz = () => navigator.vibrate([400, 150, 400, 150, 400]);
  buzz();
  const timer = window.setInterval(buzz, PHRASE_SECONDS * 1000);
  return () => {
    window.clearInterval(timer);
    navigator.vibrate(0);
  };
}
