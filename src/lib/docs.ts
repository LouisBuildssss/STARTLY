// Kleine "Dokumente" eines Kontos: Whiteboard-Seiten, Ziele pro Aufgabe (Dauer/Anzahl),
// Fokus-Zeiten und Gewohnheiten (die stehen in habits.ts).
//
// Sie liegen in der Tabelle questionnaire_answers. Die hat ein freies Feld (jsonb "answers"),
// und jeder sieht dort nur die eigenen Zeilen (RLS). Das Feld "kind" sagt, was es ist;
// Zeilen ohne "kind" sind die alten Fragebogen-Antworten. Bewusst so gelöst, damit für neue
// Funktionen keine Datenbank-Änderung nötig ist. Beim Löschen des Kontos verschwindet alles mit.
import { createClient } from "@/lib/supabase/client";
import type { FocusEntry, Target } from "@/lib/types";

const table = () => createClient().from("questionnaire_answers");

// ---------- Whiteboard ----------

export type BoardColor = "ink" | "gold" | "red";
/**
 * Alle Maße in Board-Einheiten: Bei 100 % passen 1000 × 1414 in den Rahmen (siehe boardView.ts).
 * size: wie groß geschrieben bzw. wie dick gemalt (1 = normal; fehlt bei Seiten von vor dem Zoom).
 * width: ab dieser Breite bricht der Text um (fehlt bei Texten von vor dem endlosen Board).
 */
export type BoardText = { id: string; x: number; y: number; text: string; color: BoardColor; size?: number; width?: number };
/** points: x1, y1, x2, y2, … */
export type BoardStroke = { id: string; color: BoardColor; points: number[]; size?: number };
export type BoardContent = { texts: BoardText[]; strokes: BoardStroke[] };
/** order: Zeitpunkt des Anlegens – danach wird sortiert. */
export type BoardPage = BoardContent & { id: string; order: number };

export async function fetchBoardPages(): Promise<BoardPage[]> {
  const { data, error } = await table().select("id, answers").eq("answers->>kind", "board");
  if (error) throw error;
  return (data as { id: string; answers: Partial<BoardPage> }[])
    .map((row) => ({
      id: row.id,
      order: row.answers.order ?? 0,
      texts: row.answers.texts ?? [],
      strokes: row.answers.strokes ?? [],
    }))
    .sort((a, b) => a.order - b.order);
}

export async function saveBoardPage(page: BoardPage): Promise<void> {
  const { id, order, texts, strokes } = page;
  const { error } = await table().upsert({ id, answers: { kind: "board", order, texts, strokes } });
  if (error) throw error;
}

export async function deleteBoardPage(id: string): Promise<void> {
  const { error } = await table().delete().eq("id", id).eq("answers->>kind", "board");
  if (error) throw error;
}

// ---------- Ziel pro Aufgabe: Dauer oder Anzahl ----------

/** Ziel einer Aufgabe und was davon schon geschafft ist. */
export type TaskTarget = { target: Target; secs: number; count: number };

export async function fetchTargets(taskIds: string[]): Promise<Record<string, TaskTarget>> {
  if (taskIds.length === 0) return {};
  const { data, error } = await table().select("answers").in("answers->>kind", ["target", "focus"]).in("answers->>taskId", taskIds);
  if (error) throw error;
  const rows = (data as { answers: { kind: string; taskId: string; target?: Target } & Partial<FocusEntry> }[]).map((r) => r.answers);
  const result: Record<string, TaskTarget> = {};
  for (const row of rows) {
    if (row.kind === "target" && row.target) result[row.taskId] = { target: row.target, secs: 0, count: 0 };
  }
  for (const row of rows) {
    const entry = result[row.taskId];
    if (row.kind !== "focus" || !entry) continue;
    entry.secs += row.secs ?? 0;
    entry.count += row.count ?? 0;
  }
  return result;
}

export async function addTargets(list: { taskId: string; target: Target }[]): Promise<void> {
  if (list.length === 0) return;
  const { error } = await table().insert(list.map((x) => ({ answers: { kind: "target", ...x } })));
  if (error) throw error;
}

export async function removeTarget(taskId: string): Promise<void> {
  const { error } = await table().delete().eq("answers->>kind", "target").eq("answers->>taskId", taskId);
  if (error) throw error;
}

export async function setTarget(taskId: string, target: Target | null): Promise<void> {
  await removeTarget(taskId);
  if (target) await addTargets([{ taskId, target }]);
}

// ---------- Fokus-Zeiten ----------

export async function logFocus(entry: FocusEntry): Promise<void> {
  const { error } = await table().insert({ answers: { kind: "focus", ...entry } });
  if (error) throw error;
}

/** Alle Fokus-Zeiten ab einem Tag ("2026-12-09"), älteste zuerst. */
export async function fetchFocusSince(fromKey: string): Promise<FocusEntry[]> {
  const { data, error } = await table()
    .select("answers, created_at")
    .eq("answers->>kind", "focus")
    .gte("answers->>day", fromKey)
    .order("created_at");
  if (error) throw error;
  return (data as unknown as { answers: FocusEntry }[]).map((r) => r.answers);
}
