"use client";
// "Plan my day": Aufgaben für heute oder morgen eintragen.
// Entweder einzeln (Titel + Uhrzeit) oder als Freitext, den die KI in Aufgaben verwandelt.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/AppShell";
import { Button, ErrorText, Notice, PageHeader } from "@/components/ui";
import { addTasks, fetchCurrentGoals } from "@/lib/data";
import { nextQuarterHour, nowIn, shiftDateKey, timeValue, todayKey } from "@/lib/time";
import type { DraftTask, Goal } from "@/lib/types";
import { useSpeech } from "@/lib/useSpeech";
import { t } from "@/messages/en";

let keyCounter = 0;
const newKey = () => `d${++keyCounter}`;

export default function PlanPage() {
  const router = useRouter();
  const { profile } = useSession();
  const tz = profile.timezone;

  // Abends (ab 18 Uhr) wird standardmäßig für morgen geplant.
  const [forTomorrow, setForTomorrow] = useState(() => nowIn(tz).getHours() >= 18);
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<DraftTask[]>(() => [
    { key: newKey(), title: "", time: forTomorrowDefault(tz) ? "08:00" : nextQuarterHour(tz), goal_id: null },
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
  const speech = useSpeech(appendText);

  const dayKey = forTomorrow ? shiftDateKey(todayKey(tz), 1) : todayKey(tz);
  const nowTime = timeValue(new Date(), tz);
  const filled = useMemo(() => drafts.filter((d) => d.title.trim()), [drafts]);

  function updateDraft(key: string, patch: Partial<DraftTask>) {
    setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  }

  function addRow() {
    const last = drafts[drafts.length - 1];
    let time = forTomorrow ? "08:00" : nextQuarterHour(tz);
    if (last?.time) {
      const [h, m] = last.time.split(":").map(Number);
      const next = Math.min(h * 60 + m + 60, 23 * 60 + 45);
      time = `${String(Math.floor(next / 60)).padStart(2, "0")}:${String(next % 60).padStart(2, "0")}`;
    }
    setDrafts((list) => [...list, { key: newKey(), title: "", time, goal_id: null }]);
  }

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
    <div className="space-y-5">
      <PageHeader title={t.plan.title} back="/today" />

      <div className="grid grid-cols-2 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800" role="tablist">
        {[false, true].map((tomorrow) => (
          <button
            key={String(tomorrow)}
            role="tab"
            aria-selected={forTomorrow === tomorrow}
            onClick={() => setForTomorrow(tomorrow)}
            className={`h-10 rounded-lg text-sm font-semibold ${forTomorrow === tomorrow ? "bg-white shadow dark:bg-zinc-950" : "text-zinc-500"}`}
          >
            {tomorrow ? t.plan.forTomorrow : t.plan.forToday}
          </button>
        ))}
      </div>

      <section className="space-y-3">
        <label htmlFor="plan-text" className="block text-lg font-semibold">
          {t.plan.prompt}
        </label>
        <textarea
          id="plan-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t.plan.placeholder}
          rows={4}
          maxLength={2000}
          className="w-full rounded-2xl border border-zinc-300 bg-white p-3 text-base outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <div className="flex gap-2">
          {speech.supported && (
            <Button variant="secondary" onClick={speech.toggle} aria-pressed={speech.listening}>
              {speech.listening ? `● ${t.plan.listening}` : `🎤 ${t.plan.speak}`}
            </Button>
          )}
          <Button className="flex-1" disabled={!text.trim() || aiState === "working"} onClick={runAi}>
            {aiState === "working" ? t.plan.aiWorking : t.plan.aiButton}
          </Button>
        </div>
        {aiNote && <Notice>{aiNote}</Notice>}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">{t.plan.manual}</h2>
        <ul className="space-y-2">
          {drafts.map((d) => (
            <li key={d.key} className="rounded-2xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex gap-2">
                <input
                  aria-label={t.plan.rowTitle}
                  value={d.title}
                  onChange={(e) => updateDraft(d.key, { title: e.target.value })}
                  placeholder={t.plan.rowTitle}
                  maxLength={200}
                  className="h-11 min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
                <input
                  aria-label={t.today.timeLabel}
                  type="time"
                  value={d.time}
                  onChange={(e) => updateDraft(d.key, { time: e.target.value })}
                  className="h-11 w-28 rounded-xl border border-zinc-300 bg-white px-2 dark:border-zinc-700 dark:bg-zinc-950"
                />
                <button
                  aria-label={t.common.delete}
                  onClick={() => setDrafts((list) => (list.length > 1 ? list.filter((x) => x.key !== d.key) : list))}
                  className="h-11 w-9 rounded-xl text-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  ×
                </button>
              </div>
              {weekGoals.length > 0 && (
                <select
                  aria-label={t.today.goalLabel}
                  value={d.goal_id ?? ""}
                  onChange={(e) => updateDraft(d.key, { goal_id: e.target.value || null })}
                  className="mt-2 h-10 w-full rounded-xl border border-zinc-200 bg-white px-2 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
                >
                  <option value="">{t.today.noGoal}</option>
                  {weekGoals.map((g) => (
                    <option key={g.id} value={g.id}>
                      🎯 {g.title}
                    </option>
                  ))}
                </select>
              )}
              {!forTomorrow && d.title.trim() && d.time < nowTime && (
                <p className="mt-1 text-xs text-amber-600">{t.plan.pastTime}</p>
              )}
            </li>
          ))}
        </ul>
        <Button variant="ghost" className="w-full" onClick={addRow}>
          {t.plan.addRow}
        </Button>
      </section>

      <ErrorText>{error}</ErrorText>
      <Button size="lg" className="w-full" disabled={saving || filled.length === 0} onClick={save}>
        {saving ? t.common.saving : filled.length > 0 ? t.plan.saveCount(filled.length) : t.plan.save}
      </Button>
    </div>
  );
}

function forTomorrowDefault(tz: string) {
  return nowIn(tz).getHours() >= 18;
}
