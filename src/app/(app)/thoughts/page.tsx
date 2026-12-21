"use client";
// "My thoughts": zeigt nur, was noch unsortiert ist. Jeder Gedanke hat drei Knöpfe (Idee, Aufgabe, Sorge);
// nach dem Tippen verschwindet er sofort, und für ein paar Sekunden erscheint "Undo".
// Ideen und Sorgen liegen hinter den zwei Reitern. Alles liegt nur auf dem Gerät.

import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/components/AppShell";
import { ClearHeadButton } from "@/components/ClearHead";
import { AnimatePresence, Unfold, m } from "@/components/motion";
import { QuickAdd } from "@/components/QuickAdd";
import { AutoTextarea, Button, Choice, ErrorText, Icon, PageHeader, Sheet, icons, taskInputBase } from "@/components/ui";
import { fetchCurrentGoals } from "@/lib/data";
import { goalOptions } from "@/lib/goalChain";
import { MAX_HABITS } from "@/lib/habit";
import { fetchHabits } from "@/lib/habits";
import { parseSpokenTask } from "@/lib/spokenTask";
import {
  MAX_THOUGHT,
  closeThought,
  deleteThought,
  editThought,
  restoreThought,
  sortThought,
  thoughtTime,
  useThoughts,
  type OpenStatus,
  type Thought,
} from "@/lib/thoughts";
import { nowIn, todayKey } from "@/lib/time";
import type { Goal } from "@/lib/types";
import { usePageData } from "@/lib/useOnForeground";
import { speechLang } from "@/lib/useSpeech";
import { t } from "@/messages/en";

const TABS = ["idea", "worry"] as const;

/** Leiste unten: was gerade passiert ist, und wie man es zurücknimmt. */
type Done = { message: string; undo?: () => unknown };

export default function ThoughtsPage() {
  const { userId, profile } = useSession();
  const tz = profile.timezone;
  const thoughts = useThoughts(userId);
  const [view, setView] = useState<OpenStatus>("unsorted");
  const [editing, setEditing] = useState<Thought | null>(null);
  const [toTask, setToTask] = useState<Thought | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  // Für das Fenster "New task": Ziele und ob noch eine Gewohnheit frei ist. Ohne Internet fehlen
  // dort nur diese beiden Zusatz-Knöpfe – die Gedanken selbst brauchen keine Verbindung.
  const [extras, setExtras] = useState<{ goals: Goal[]; canAddHabit: boolean }>({ goals: [], canAddHabit: false });
  const load = useCallback(async () => {
    try {
      const [goals, habits] = await Promise.all([fetchCurrentGoals(tz), fetchHabits()]);
      setExtras({ goals: goalOptions(goals), canAddHabit: habits.length < MAX_HABITS });
    } catch {}
  }, [tz]);
  usePageData(load);

  // Kommt man später wieder, stehen wieder die unsortierten Gedanken da.
  useEffect(
    () => () => {
      setView("unsorted");
      setDone(null);
    },
    [],
  );

  const shown = thoughts.filter((x) => x.status === view);

  /** Nach jedem Tipp: Hinweis mit "Undo" zeigen (x = der Gedanke, wie er vorher war). */
  function report(ok: boolean, message: string, x: Thought) {
    setDone(ok ? { message, undo: () => restoreThought(userId, x) } : { message: t.common.error });
  }

  function sort(x: Thought, to: "idea" | "worry") {
    const status = x.status === to ? "unsorted" : to; // noch einmal auf den grünen Knopf = doch nicht
    report(sortThought(userId, x.id, status), t.thoughts.moved[status], x);
  }

  async function undo() {
    const run = done?.undo;
    setDone(null);
    try {
      await run?.();
    } catch {
      setDone({ message: t.common.error });
    }
  }

  return (
    <div className="page space-y-7">
      <PageHeader
        title={view === "unsorted" ? t.thoughts.title : t.thoughts.tabs[view]}
        back={view === "unsorted" ? "/today" : () => setView("unsorted")}
      />

      <div>
        <Choice
          wide
          options={TABS.map((x) => ({ label: t.thoughts.tabs[x], icon: null }))}
          index={view === "unsorted" ? -1 : TABS.indexOf(view)}
          onPick={(i) => setView(view === TABS[i] ? "unsorted" : TABS[i])}
        />
      </div>

      <div>
        {shown.length === 0 ? (
          <div key={view} className="calm-in flex flex-col items-center gap-4 py-12 text-center">
            {view === "unsorted" && <Icon d={icons.smile} className="h-14 w-14 text-leaf" />}
            <p className="font-display text-[25px] leading-tight">{t.thoughts.empty[view]}</p>
          </div>
        ) : (
          <ul>
            {shown.map((x) => (
              // Der sortierte Gedanke ist sofort weg, der nächste rückt genau an seine Stelle.
              <m.li
                key={x.id}
                layout="position"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
              >
                <ThoughtRow
                  thought={x}
                  tz={tz}
                  onSort={(to) => sort(x, to)}
                  onTask={() => setToTask(x)}
                  onLetGo={() => report(closeThought(userId, x.id, "done"), t.thoughts.gone, x)}
                  onEdit={() => setEditing(x)}
                  onDelete={() => window.confirm(t.thoughts.deleteConfirm) && deleteThought(userId, x.id)}
                />
              </m.li>
            ))}
          </ul>
        )}
      </div>

      {/* Unten Platz lassen, damit die Leiste mit "Undo" nichts verdeckt. */}
      <div className="space-y-4 pb-16 text-center">
        <ClearHeadButton className="w-full" />
        <p className="text-[15px] text-ink-faint">{t.thoughts.private}</p>
      </div>

      {editing && <EditSheet thought={editing} userId={userId} onClose={() => setEditing(null)} />}
      {toTask && (
        <TaskFromThought
          thought={toTask}
          tz={tz}
          {...extras}
          onClose={() => setToTask(null)}
          onAdded={(note, removeTask) => {
            closeThought(userId, toTask.id, "task");
            setToTask(null);
            setDone({
              message: note ?? t.thoughts.taskAdded,
              undo: async () => {
                await removeTask();
                restoreThought(userId, toTask);
              },
            });
          }}
        />
      )}

      <UndoBar done={done} onUndo={undo} onOver={setDone} />
    </div>
  );
}

/**
 * Text (höchstens zwei Zeilen) und direkt darunter die drei Knöpfe. Der Text bekommt immer zwei Zeilen Platz:
 * So sitzen die Knöpfe bei jedem Gedanken gleich, und beim Sortieren bleibt der Finger an derselben Stelle.
 * Antippen zeigt den ganzen Text, wann er war, und Ändern/Löschen.
 */
function ThoughtRow({
  thought: x,
  tz,
  onSort,
  onTask,
  onLetGo,
  onEdit,
  onDelete,
}: {
  thought: Thought;
  tz: string;
  onSort: (to: "idea" | "worry") => void;
  onTask: () => void;
  onLetGo: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const link = "press h-11 px-2 text-[15px] underline underline-offset-4";
  return (
    <div className="pb-7">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[52px] w-full items-end text-left">
        <span className={`min-w-0 font-display text-[21px] leading-[26px] [overflow-wrap:anywhere] ${open ? "" : "line-clamp-2"}`}>
          {x.text}
        </span>
      </button>
      <Unfold open={open}>
        <div className="flex flex-wrap items-center justify-between gap-x-3 pt-1">
          <span className="text-[15px] text-ink-faint">{thoughtTime(x, tz)}</span>
          <span className="-mr-2 flex">
            <button type="button" onClick={onEdit} className={link}>
              {t.thoughts.edit}
            </button>
            <button type="button" onClick={onDelete} className={link}>
              {t.common.delete}
            </button>
          </span>
        </div>
      </Unfold>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <SortButton icon={icons.bulb} label={t.thoughts.sort.idea} on={x.status === "idea"} onClick={() => onSort("idea")} />
        <SortButton icon={icons.check} label={t.thoughts.sort.task} onClick={onTask} />
        <SortButton icon={icons.thought} label={t.thoughts.sort.worry} on={x.status === "worry"} onClick={() => onSort("worry")} />
      </div>
      {x.status === "worry" && (
        <Button variant="secondary" className="mt-2 w-full" onClick={onLetGo}>
          <Icon d={icons.breeze} />
          {t.thoughts.letGo}
        </Button>
      )}
    </div>
  );
}

/** Idee / Aufgabe / Sorge. Grün = so ist der Gedanke gerade einsortiert. */
function SortButton({ icon, label, on, onClick }: { icon: string; label: string; on?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      data-ink=""
      aria-pressed={on}
      onClick={onClick}
      className={`press flex h-14 items-center justify-center gap-2 border text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 ${
        on ? "border-leaf bg-leaf text-on-leaf" : "border-ink bg-canvas text-ink"
      }`}
    >
      <Icon d={icon} className="h-5 w-5 shrink-0" />
      {label}
    </button>
  );
}

/** Bleibt 5 Sekunden stehen. Sortiert man weiter, wechselt nur der Text – die Leiste zappelt nicht. */
function UndoBar({ done, onUndo, onOver }: { done: Done | null; onUndo: () => void; onOver: (none: null) => void }) {
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => onOver(null), 5000);
    return () => clearTimeout(id);
  }, [done, onOver]);
  return (
    <div
      data-float=""
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-40 m-0! flex justify-center px-5"
    >
      <AnimatePresence>
        {done && (
          <m.div
            key="bar"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="pointer-events-auto flex min-h-14 w-full max-w-md items-center justify-between gap-3 border border-canvas bg-primary pl-5 text-[15px] text-on-primary"
          >
            <span className="min-w-0 py-2">{done.message}</span>
            {done.undo && (
              <button type="button" onClick={onUndo} className="press h-14 shrink-0 px-5 font-medium underline underline-offset-4">
                {t.thoughts.undo}
              </button>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function EditSheet({ thought, userId, onClose }: { thought: Thought; userId: string; onClose: () => void }) {
  const [text, setText] = useState(thought.text);
  const [failed, setFailed] = useState(false);
  function save() {
    if (!text.trim()) return;
    if (editThought(userId, thought.id, text)) onClose();
    else setFailed(true);
  }
  return (
    <Sheet open onClose={onClose} title={t.thoughts.editTitle}>
      <div className="space-y-6">
        <AutoTextarea
          value={text}
          onValue={setText}
          onEnter={save}
          enterKeyHint="done"
          aria-label={t.thoughts.label}
          maxLength={MAX_THOUGHT}
          className={`${taskInputBase} max-h-[40dvh] w-full overflow-y-auto`}
        />
        {failed && <ErrorText>{t.thoughts.saveFailed}</ErrorText>}
        <Button className="w-full" size="lg" disabled={!text.trim()} onClick={save}>
          {t.common.save}
        </Button>
      </div>
    </Sheet>
  );
}

/**
 * Dasselbe Formular wie auf Today, der Text steht schon drin. Nennt der Gedanke selbst einen Tag oder eine
 * Uhrzeit ("Montag um 16 Uhr Zahnarzt"), ist auch das gleich ausgewählt.
 */
function TaskFromThought({
  thought,
  tz,
  goals,
  canAddHabit,
  onClose,
  onAdded,
}: {
  thought: Thought;
  tz: string;
  goals: Goal[];
  canAddHabit: boolean;
  onClose: () => void;
  onAdded: (note: string | undefined, undo: () => Promise<void>) => void;
}) {
  const today = todayKey(tz);
  const [start] = useState(() => {
    const now = nowIn(tz);
    const text = thought.text.slice(0, 200); // so lang darf eine Aufgabe sein
    const found = parseSpokenTask(text, now.getHours() * 60 + now.getMinutes(), today, speechLang());
    if (!found.time && !found.day && !found.daily) return { title: text, time: null, day: today, daily: false };
    return { title: found.title || text, time: found.time, day: found.day ?? today, daily: found.daily && canAddHabit };
  });
  const [day, setDay] = useState(start.day);
  const [failed, setFailed] = useState(false);

  return (
    <Sheet open onClose={onClose} title={t.thoughts.newTask}>
      <div className="space-y-4">
        <QuickAdd
          tz={tz}
          today={today}
          day={day}
          onDay={setDay}
          canAddHabit={canAddHabit}
          goalOptions={goals}
          start={start}
          submitLabel={t.thoughts.addTask}
          onAdded={async (note, undo) => onAdded(note, undo)}
          onError={() => setFailed(true)}
        />
        {failed && <ErrorText>{t.common.error}</ErrorText>}
      </div>
    </Sheet>
  );
}
