"use client";
// "Plan my day": mehrere Aufgaben auf einmal eintragen, für heute oder morgen.
// Zuerst kommt die normale Eingabe (Titel + Uhrzeit). Nur wenn die KI eingeschaltet ist,
// gibt es darunter zusätzlich das Freitext-Feld, das die KI in Aufgaben verwandelt.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/AppShell";
import { AnimatePresence, InkBlock, m } from "@/components/motion";
import { AutoTextarea, Button, ErrorText, Icon, Notice, PageHeader, icons, inputBase, taskInputBase } from "@/components/ui";
import { addTasks, fetchCurrentGoals } from "@/lib/data";
import { splitSpokenTasks } from "@/lib/spokenTask";
import { nextQuarterHour, nowIn, shiftDateKey, timeValue, todayKey } from "@/lib/time";
import type { DraftTask, Goal } from "@/lib/types";
import { speechLang, useSpeech } from "@/lib/useSpeech";
import { t } from "@/messages/en";

let keyCounter = 0;
const newKey = () => `d${++keyCounter}`;

/** Abends (ab 18 Uhr) wird standardmäßig für morgen geplant. */
function eveningNow(tz: string) {
  return nowIn(tz).getHours() >= 18;
}

export function PlanScreen({ aiEnabled }: { aiEnabled: boolean }) {
  const router = useRouter();
  const { profile } = useSession();
  const tz = profile.timezone;

  const [forTomorrow, setForTomorrow] = useState(() => eveningNow(tz));
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<DraftTask[]>(() => [
    { key: newKey(), title: "", time: eveningNow(tz) ? "08:00" : nextQuarterHour(tz), goal_id: null },
  ]);
  const [weekGoals, setWeekGoals] = useState<Goal[]>([]);
  const [aiState, setAiState] = useState<"idle" | "working">("idle");
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchCurrentGoals(tz)
      .then((g) => setWeekGoals(g.week.filter((x) => x.status === "active")))
      .catch(() => {});
  }, [tz]);

  const appendText = useCallback((spoken: string) => setText((prev) => (prev ? `${prev} ${spoken}` : spoken)), []);
  const aiSpeech = useSpeech({ onFinal: appendText });

  // Aufgaben einsprechen: "Mathe um 4 und Joggen um 6" → zwei Zeilen mit Uhrzeit
  const [live, setLive] = useState("");
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const taskSpeech = useSpeech({ onPartial: setLive, onFinal: addSpoken });

  const dayKey = forTomorrow ? shiftDateKey(todayKey(tz), 1) : todayKey(tz);
  const nowTime = timeValue(new Date(), tz);
  const filled = useMemo(() => drafts.filter((d) => d.title.trim()), [drafts]);

  function updateDraft(key: string, patch: Partial<DraftTask>) {
    setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  }

  /** Uhrzeit für eine neue Zeile: eine Stunde nach der letzten (oder die nächste Viertelstunde). */
  function timeAfter(last: string | undefined, tomorrow: boolean) {
    if (!last) return tomorrow ? "08:00" : nextQuarterHour(tz);
    const [h, m] = last.split(":").map(Number);
    const next = Math.min(h * 60 + m + 60, 23 * 60 + 45);
    return `${String(Math.floor(next / 60)).padStart(2, "0")}:${String(next % 60).padStart(2, "0")}`;
  }

  function addRow() {
    const time = timeAfter(drafts[drafts.length - 1]?.time, forTomorrow);
    setDrafts((list) => [...list, { key: newKey(), title: "", time, goal_id: null }]);
  }

  function addSpoken(spoken: string) {
    setLive("");
    const now = nowIn(tz);
    const tasks = splitSpokenTasks(spoken, now.getHours() * 60 + now.getMinutes(), speechLang());
    if (tasks.length === 0) return;
    const tomorrow = forTomorrow || tasks.some((x) => x.tomorrow);
    if (tomorrow) setForTomorrow(true);
    setDrafts((list) => {
      const kept = list.filter((d) => d.title.trim());
      let last = kept[kept.length - 1]?.time;
      const added = tasks.map((x) => {
        const time = x.time ?? timeAfter(last, tomorrow);
        last = time;
        return { key: newKey(), title: x.title, time, goal_id: null };
      });
      return [...kept, ...added];
    });
    setVoiceNote(t.voice.planAdded(tasks.length));
  }

  function toggleTaskSpeech() {
    setVoiceNote(null);
    if (taskSpeech.listening) return taskSpeech.stop();
    taskSpeech.start();
  }

  const voiceHint =
    taskSpeech.problem === "denied"
      ? t.voice.denied
      : taskSpeech.problem === "silent"
        ? t.voice.silent
        : taskSpeech.problem === "unsupported"
          ? t.voice.keyboard
          : null;

  async function runAi() {
    if (!text.trim()) return;
    setAiState("working");
    setAiNote(null);
    setError(null);
    try {
      const res = await fetch("/api/ai/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          day: forTomorrow ? "tomorrow" : "today",
          weekGoals: weekGoals.map((g) => ({ id: g.id, title: g.title })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiNote(body.error === "notSetUp" ? t.plan.aiNotSetUp : body.error === "limit" ? t.plan.aiLimit : t.plan.aiFailed);
        return;
      }
      const suggested = (body.tasks as { title: string; time: string; goal_id: string | null }[]) ?? [];
      if (suggested.length === 0) {
        setAiNote(t.plan.aiEmpty);
        return;
      }
      setDrafts((list) => [
        ...list.filter((d) => d.title.trim()),
        ...suggested.map((s) => ({ key: newKey(), title: s.title, time: s.time, goal_id: s.goal_id })),
      ]);
      setText("");
      setAiNote(t.plan.aiReview);
    } catch {
      setAiNote(t.common.offline);
    } finally {
      setAiState("idle");
    }
  }

  async function save() {
    if (filled.length === 0) return setError(t.plan.nothingToSave);
    setSaving(true);
    setError(null);
    try {
      await addTasks(filled, dayKey, tz);
      router.push("/today");
    } catch {
      setError(t.common.error);
      setSaving(false);
    }
  }

  return (
    <div className="page space-y-8">
      <PageHeader title={t.plan.title} back="/today" />

      <div className="relative isolate border border-ink bg-canvas">
        <InkBlock index={forTomorrow ? 1 : 0} count={2} />
        <div className="invert-layer grid grid-cols-2" role="tablist">
          {[false, true].map((tomorrow) => (
            <button
              key={String(tomorrow)}
              role="tab"
              aria-selected={forTomorrow === tomorrow}
              onClick={() => setForTomorrow(tomorrow)}
              className="press h-12 text-[15px] font-medium focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-current"
            >
              {tomorrow ? t.plan.forTomorrow : t.plan.forToday}
            </button>
          ))}
        </div>
        <InkBlock tint index={forTomorrow ? 1 : 0} count={2} />
      </div>

      <section className="space-y-4">
        <div className="space-y-1.5">
          <h2 className="font-display text-[30px] leading-none">{t.plan.prompt}</h2>
          <p className="text-[14px] leading-relaxed text-ink-soft">{t.plan.manualHint}</p>
        </div>
        <ul>
          <AnimatePresence initial={false}>
            {drafts.map((d) => (
              <m.li
                key={d.key}
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 38 }}
                className="overflow-hidden"
              >
                <div className="pb-4">
                  <div className="flex items-start gap-3">
                    <AutoTextarea
                      aria-label={t.plan.rowTitle}
                      value={d.title}
                      onValue={(v) => updateDraft(d.key, { title: v })}
                      onEnter={() => (document.activeElement as HTMLElement | null)?.blur()}
                      enterKeyHint="done"
                      placeholder={t.plan.rowTitle}
                      maxLength={200}
                      className={`${taskInputBase} min-w-0 flex-1`}
                    />
                    <input
                      aria-label={t.today.timeLabel}
                      type="time"
                      value={d.time}
                      onChange={(e) => updateDraft(d.key, { time: e.target.value })}
                      className={`${inputBase} h-11 w-[92px] shrink-0 tabular-nums`}
                    />
                    <button
                      aria-label={t.common.delete}
                      onClick={() => setDrafts((list) => (list.length > 1 ? list.filter((x) => x.key !== d.key) : list))}
                      className="press -mr-2 flex h-11 w-9 items-center justify-center text-ink"
                    >
                      <Icon d="M6 6l12 12M18 6L6 18" className="h-4 w-4" />
                    </button>
                  </div>
                  {weekGoals.length > 0 && (
                    <select
                      aria-label={t.today.goalLabel}
                      value={d.goal_id ?? ""}
                      onChange={(e) => updateDraft(d.key, { goal_id: e.target.value || null })}
                      className="mt-1 h-10 w-full truncate bg-transparent pr-5 text-[16px] text-ink-soft outline-none"
                    >
                      <option value="">{t.today.noGoal}</option>
                      {weekGoals.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                  )}
                  {!forTomorrow && d.title.trim() && d.time < nowTime && (
                    <p className="mt-2 text-[13px] text-ink-soft">{t.plan.pastTime}</p>
                  )}
                </div>
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
        {taskSpeech.listening && (
          <p className="border-l-[3px] border-ink py-0.5 pl-4 text-[14px] leading-relaxed text-ink" aria-live="polite">
            {live || t.voice.planHint}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant={taskSpeech.listening ? "primary" : "secondary"}
            onClick={toggleTaskSpeech}
            aria-pressed={taskSpeech.listening}
            className={taskSpeech.listening ? "mic-live" : undefined}
          >
            <Icon d={icons.mic} className="h-[18px] w-[18px]" />
            {taskSpeech.listening ? t.voice.listening : t.voice.planButton}
          </Button>
          <Button variant="secondary" onClick={addRow}>
            {t.plan.addRow}
          </Button>
        </div>
        {voiceHint && <p className="text-[13px] leading-relaxed text-ink-soft">{voiceHint}</p>}
        {voiceNote && <Notice>{voiceNote}</Notice>}
      </section>

      {aiEnabled && (
        <section className="rule space-y-4 pt-6">
          <label htmlFor="plan-text" className="block text-[15px] font-medium text-ink">
            {t.plan.aiHeading}
          </label>
          <textarea
            id="plan-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t.plan.placeholder}
            rows={3}
            maxLength={2000}
            className={`${inputBase} w-full resize-none py-2 leading-relaxed`}
          />
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() => (aiSpeech.listening ? aiSpeech.stop() : aiSpeech.start() || document.getElementById("plan-text")?.focus())}
              aria-pressed={aiSpeech.listening}
            >
              <Icon d={icons.mic} className="h-[18px] w-[18px]" />
              {aiSpeech.listening ? t.plan.listening : t.plan.speak}
            </Button>
            <Button variant="secondary" className="flex-1" disabled={!text.trim() || aiState === "working"} onClick={runAi}>
              <Icon d={icons.sparkle} className="h-[18px] w-[18px]" />
              {aiState === "working" ? t.plan.aiWorking : t.plan.aiButton}
            </Button>
          </div>
          {aiNote && <Notice>{aiNote}</Notice>}
        </section>
      )}

      <ErrorText>{error}</ErrorText>
      <Button size="lg" className="w-full" disabled={saving || filled.length === 0} onClick={save}>
        {saving ? t.common.saving : filled.length > 0 ? t.plan.saveCount(filled.length) : t.plan.save}
      </Button>
    </div>
  );
}
