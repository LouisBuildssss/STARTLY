// Hilfsfunktionen für Datum und Uhrzeit.
// Regel: In der Datenbank steht alles in UTC (Weltzeit). Angezeigt wird es
// in der Zeitzone des Nutzers (z. B. "Europe/Berlin").
import { TZDate } from "@date-fns/tz";
import { addDays, format, startOfMonth, startOfWeek, startOfYear, subDays } from "date-fns";

/** Jetzt, in der Zeitzone des Nutzers. */
export function nowIn(tz: string): TZDate {
  return TZDate.tz(tz);
}

/** Ein Zeitpunkt (ISO-Text oder Date) als Datum in der Zeitzone des Nutzers. */
export function inTz(value: string | Date | number, tz: string): TZDate {
  return new TZDate(new Date(value).getTime(), tz);
}

/** "2026-11-27" – das Datum eines Zeitpunkts in der Zeitzone des Nutzers. */
export function dateKey(value: string | Date | number, tz: string): string {
  return format(inTz(value, tz), "yyyy-MM-dd");
}

export function todayKey(tz: string): string {
  return format(nowIn(tz), "yyyy-MM-dd");
}

export function shiftDateKey(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return format(addDays(new Date(y, m - 1, d), days), "yyyy-MM-dd");
}

/** Datum ("2026-11-27") + Uhrzeit ("14:30") in der Zeitzone des Nutzers → UTC-Text für die Datenbank. */
export function toUtcIso(key: string, time: string, tz: string): string {
  const [y, m, d] = key.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(new TZDate(y, m - 1, d, h, min, tz).getTime()).toISOString();
}

/** Beginn und Ende eines Tages (in Nutzer-Zeitzone) als UTC-Text – für Datenbank-Abfragen. */
export function dayRangeUtc(key: string, tz: string): { from: string; to: string } {
  return { from: toUtcIso(key, "00:00", tz), to: toUtcIso(shiftDateKey(key, 1), "00:00", tz) };
}

/** "14:30" – Uhrzeit eines Zeitpunkts in der Zeitzone des Nutzers (für Eingabefelder). */
export function timeValue(value: string | Date, tz: string): string {
  return format(inTz(value, tz), "HH:mm");
}

/** Uhrzeit hübsch für die Anzeige, im Format des Geräts (z. B. "2:30 PM" oder "14:30"). */
export function formatTime(value: string | Date, tz: string): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: tz,
  }).format(new Date(value));
}

/** Kurzer Wochentag, z. B. "Mon". */
export function weekdayShort(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { weekday: "short" }).format(new Date(y, m - 1, d));
}

/** Kurzer Monat, z. B. "Dec". */
export function monthShort(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { month: "short" }).format(new Date(y, m - 1, d));
}

/** Tag im Monat, z. B. 27. */
export function dayOfMonth(key: string): number {
  return Number(key.slice(8));
}

/** Datum lesbar, z. B. "Friday, Nov 27". */
export function formatDayLong(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { weekday: "long", month: "short", day: "numeric" }).format(
    new Date(y, m - 1, d),
  );
}

/** Erster Tag der aktuellen Woche (Montag), des Monats, des Jahres – als "yyyy-MM-dd". */
export function periodStart(level: "week" | "month" | "year", tz: string, offset = 0): string {
  const now = nowIn(tz);
  if (level === "week") return format(addDays(startOfWeek(now, { weekStartsOn: 1 }), offset * 7), "yyyy-MM-dd");
  if (level === "month") {
    const s = startOfMonth(now);
    return format(new Date(s.getFullYear(), s.getMonth() + offset, 1), "yyyy-MM-dd");
  }
  const s = startOfYear(now);
  return format(new Date(s.getFullYear() + offset, 0, 1), "yyyy-MM-dd");
}

/** Die letzten n Tage (inkl. heute) als Liste von "yyyy-MM-dd", ältester zuerst. */
export function lastDays(n: number, tz: string): string[] {
  const now = nowIn(tz);
  return Array.from({ length: n }, (_, i) => format(subDays(now, n - 1 - i), "yyyy-MM-dd"));
}

/** Nächste volle Viertelstunde ab jetzt, als "HH:mm" (Vorschlag für neue Aufgaben). */
export function nextQuarterHour(tz: string): string {
  const now = nowIn(tz);
  const minutes = now.getHours() * 60 + now.getMinutes();
  const next = Math.min(Math.ceil((minutes + 1) / 15) * 15, 23 * 60 + 45);
  return `${String(Math.floor(next / 60)).padStart(2, "0")}:${String(next % 60).padStart(2, "0")}`;
}

/** Eine Stunde nach "HH:mm", spätestens 23:45 (Vorschlag für die nächste Aufgabe). */
export function hourAfter(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const next = Math.min(h * 60 + m + 60, 23 * 60 + 45);
  return `${String(Math.floor(next / 60)).padStart(2, "0")}:${String(next % 60).padStart(2, "0")}`;
}

/** Dauer lesbar: "40 sec", "25 min", "1 h 20 min". */
export function formatDuration(secs: number): string {
  if (secs > 0 && secs < 60) return `${Math.round(secs)} sec`;
  const minutes = Math.round(secs / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Uhr-Anzeige: "24:59" oder "1:05:00". */
export function formatClock(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const pad = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  const rest = `${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return h > 0 ? `${h}:${rest}` : rest;
}

/** Ist das eine gültige Zeitzone? */
export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}
