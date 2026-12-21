"use client";
// "My thoughts": alle aufgeschriebenen Gedanken. Unsortierte stehen oben (kräftiger Strich links).
// Jeder lässt sich mit einem Tipp sortieren: Idee, Aufgabe oder Sorge. Alles liegt nur auf dem Gerät.

import { useCallback, useState } from "react";
import { useSession } from "@/components/AppShell";
import { ClearHeadButton } from "@/components/ClearHead";
import { AnimatePresence, Unfold, m } from "@/components/motion";
import { QuickAdd } from "@/components/QuickAdd";
import { AutoTextarea, Button, Choice, ErrorText, Icon, PageHeader, Sheet, Strike, Toast, icons, taskInputBase } from "@/components/ui";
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
  isOpen,
  reopenThought,
  sortThought,
  thoughtLabel,
  thoughtTime,
  useThoughts,
  type Thought,
} from "@/lib/thoughts";
import { nowIn, todayKey } from "@/lib/time";
import type { Goal } from "@/lib/types";
import { usePageData } from "@/lib/useOnForeground";
import { speechLang } from "@/lib/useSpeech";
import { t } from "@/messages/en";

const FILTERS = ["all", "unsorted", "idea", "worry"] as const;

export default function ThoughtsPage() {
  const { userId, profile } = useSession();
  const tz = profile.timezone;
  const thoughts = useThoughts(userId);
  const [filter, setFilter] = useState(0);
  const [showTicked, setShowTicked] = useState(false);
  const [editing, setEditing] = useState<Thought | null>(null);
  const [toTask, setToTask] = useState<Thought | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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

  const open = thoughts.filter(isOpen);
  const ticked = thoughts.filter((x) => !isOpen(x));
  const kind = FILTERS[filter];
  const shown =
    kind === "all"
      ? [...open.filter((x) => x.status === "unsorted"), ...open.filter((x) => x.status !== "unsorted")]
      : open.filter((x) => x.status === kind);

  return (
    <div className="page space-y-7">
      <div className="space-y-3">
        <PageHeader title={t.thoughts.title} back="/today" />
        <p className="text-[15px] text-ink-soft">{t.thoughts.private}</p>
      </div>

      <div>
        <ClearHeadButton className="w-full" />
      </div>

      <div role="group" aria-label={t.thoughts.filter}>
        <Choice wide options={FILTERS.map((x) => ({ label: t.thoughts.filters[x], icon: null }))} index={filter} onPick={setFilter} />
      </div>

      <div>
        {shown.length === 0 && <p className="py-2 text-[15px] text-ink-faint">{t.thoughts.empty}</p>}
        <ul>
          <AnimatePresence initial={false}>
            {shown.map((x) => (
              <m.li
                key={x.id}
                layout="position"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 38 }}
                className="overflow-hidden"
              >
                <ThoughtRow
                  thought={x}
                  tz={tz}
                  onEdit={() => setEditing(x)}
                  onTask={() => setToTask(x)}
                  onSort={(status) => sortThought(userId, x.id, x.status === status ? "unsorted" : status)}
                  onLetGo={() => closeThought(userId, x.id, "done")}
                />
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>

      {ticked.length > 0 && (
        <div>
          <button
            type="button"
            aria-expanded={showTicked}
            onClick={() => setShowTicked(!showTicked)}
            className="flex min-h-11 w-full items-center justify-between gap-4 text-left font-display text-[25px] leading-none"
          >
            {t.thoughts.ticked}
            <Icon
              d={icons.chevronRight}
              className={`h-5 w-5 shrink-0 transition-transform duration-300 ease-ink ${showTicked ? "rotate-90" : ""}`}
            />
          </button>
          <Unfold open={showTicked}>
            <ul className="pt-2">
              {ticked.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => setEditing(x)} className="block w-full py-3 text-left">
                    <span className="block whitespace-pre-line font-display text-[21px] leading-[26px] [overflow-wrap:anywhere]">
                      <Strike on>{x.text}</Strike>
                    </span>
                    <span className="mt-1 block text-[15px] text-ink-faint">
                      {thoughtLabel(x)} · {thoughtTime(x, tz)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Unfold>
        </div>
      )}

      {editing && <EditSheet thought={editing} userId={userId} onClose={() => setEditing(null)} />}
      {toTask && (
        <TaskFromThought
          thought={toTask}
          tz={tz}
          {...extras}
          onClose={() => setToTask(null)}
          onAdded={(note) => {
            closeThought(userId, toTask.id, "task");
            setToTask(null);
            setToast(note ?? t.thoughts.taskAdded);
          }}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function ThoughtRow({
  thought: x,
  tz,
  onEdit,
  onTask,
  onSort,
  onLetGo,
}: {
  thought: Thought;
  tz: string;
  onEdit: () => void;
  onTask: () => void;
  onSort: (status: "idea" | "worry") => void;
  onLetGo: () => void;
}) {
  const unsorted = x.status === "unsorted";
  return (
    <div className="pb-9">
      <div className={unsorted ? "border-l-[3px] border-ink pl-4" : ""}>
        <div className="flex items-start gap-2">
          <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
            <span className="block font-display text-[21px] leading-[26px] [overflow-wrap:anywhere]">{x.text}</span>
            <span className="mt-1 block text-[15px] text-ink-faint">
              <span className={unsorted ? "font-medium text-ink" : ""}>{thoughtLabel(x)}</span> · {thoughtTime(x, tz)}
            </span>
          </button>
          <button
            type="button"
            onClick={onEdit}
            aria-label={t.thoughts.edit}
            className="press -mr-3 -mt-2.5 flex h-11 w-11 shrink-0 items-center justify-center text-ink"
          >
            <Icon d={icons.pen} />
          </button>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <SortButton icon={icons.bulb} label={t.thoughts.sort.idea} on={x.status === "idea"} onClick={() => onSort("idea")} />
          <SortButton icon={icons.check} label={t.thoughts.sort.task} onClick={onTask} />
          <SortButton icon={icons.thought} label={t.thoughts.sort.worry} on={x.status === "worry"} onClick={() => onSort("worry")} />
        </div>
        <Unfold open={x.status === "worry"}>
          <div className="pt-2">
            <Button variant="secondary" className="w-full" onClick={onLetGo}>
              <Icon d={icons.breeze} />
              {t.thoughts.letGo}
            </Button>
          </div>
        </Unfold>
      </div>
    </div>
  );
}

/** Idee / Aufgabe / Sorge. Grün = so ist der Gedanke gerade einsortiert (noch ein Tipp nimmt es zurück). */
function SortButton({ icon, label, on, onClick }: { icon: string; label: string; on?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      data-ink=""
      aria-pressed={on}
      onClick={onClick}
      className={`press flex h-12 items-center justify-center gap-2 border text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 ${
        on ? "border-leaf bg-leaf text-on-leaf" : "border-ink bg-canvas text-ink"
      }`}
    >
      <Icon d={icon} className="h-5 w-5 shrink-0" />
      {label}
    </button>
  );
}

function EditSheet({ thought, userId, onClose }: { thought: Thought; userId: string; onClose: () => void }) {
  const [text, setText] = useState(thought.text);
  const [failed, setFailed] = useState(false);
  const finish = (ok: boolean) => (ok ? onClose() : setFailed(true));
  return (
    <Sheet open onClose={onClose} title={t.thoughts.edit}>
      <div className="space-y-6">
        <label className="block">
          <span className="block text-[15px] text-ink-soft">{t.thoughts.label}</span>
          <AutoTextarea
            value={text}
            onValue={setText}
            onEnter={() => (document.activeElement as HTMLElement | null)?.blur()}
            enterKeyHint="done"
            maxLength={MAX_THOUGHT}
            className={`${taskInputBase} max-h-[40dvh] w-full overflow-y-auto`}
          />
        </label>
        {failed && <ErrorText>{t.thoughts.saveFailed}</ErrorText>}
        <Button className="w-full" size="lg" disabled={!text.trim()} onClick={() => finish(editThought(userId, thought.id, text))}>
          {t.common.save}
        </Button>
        <div className="flex gap-2">
          {!isOpen(thought) && (
            <Button variant="secondary" className="flex-1" onClick={() => finish(reopenThought(userId, thought.id))}>
              {t.thoughts.bringBack}
            </Button>
          )}
          <Button
            variant="ghost"
            className="flex-1"
            onClick={() => window.confirm(t.thoughts.deleteConfirm) && finish(deleteThought(userId, thought.id))}
          >
            {t.common.delete}
          </Button>
        </div>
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
  onAdded: (note?: string) => void;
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
          onAdded={async (note) => onAdded(note)}
          onError={() => setFailed(true)}
        />
        {failed && <ErrorText>{t.common.error}</ErrorText>}
      </div>
    </Sheet>
  );
}
