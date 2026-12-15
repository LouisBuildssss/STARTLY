"use client";
// Einstellungen: Uhrzeiten, Zeitzone, Nachhaken, Mitteilungen, Konto, Rechtliches.

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/AppShell";
import { FeedbackSheet } from "@/components/FeedbackSheet";
import { InstallGuide } from "@/components/InstallGuide";
import { RecoveryCodes } from "@/components/RecoveryCodes";
import { Button, Card, Display, ErrorText, Field, Notice, SectionTitle, SelectField, Sheet, Switch, Toast } from "@/components/ui";
import { startAlarmSound, unlockAlarmSound } from "@/lib/alarmSound";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/username";
import { enablePush, getPushState, type PushState } from "@/lib/push/client";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { t } from "@/messages/en";

const INTERVALS = [5, 10, 15, 30];
const MAXES = [3, 5, 10];

/** Auswahl-Liste, die auch einen älteren, nicht mehr angebotenen Wert enthält. */
function withCurrent(list: number[], current: number) {
  return [...new Set([...list, current])].sort((a, b) => a - b);
}

function timeZones(current: string): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  const list = intl.supportedValuesOf?.("timeZone") ?? [];
  return list.includes(current) ? list : [current, ...list];
}

export default function SettingsPage() {
  const router = useRouter();
  const { userId, profile, setProfile, alarmEnabled, setAlarmEnabled, displayName, setDisplayName } = useSession();
  const [alarmBusy, setAlarmBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const stopPreview = useRef<(() => void) | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [push, setPush] = useState<PushState | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNote, setPushNote] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | "install" | "password" | "codes" | "delete" | "feedback">(null);
  const zones = useMemo(() => timeZones(profile.timezone), [profile.timezone]);

  useEffect(() => {
    getPushState().then(setPush);
  }, []);

  async function save(patch: Partial<Profile>) {
    setError(null);
    const { data, error: saveError } = await createClient().from("profiles").update(patch).eq("id", userId).select("*").single();
    if (saveError) {
      setError(t.common.error);
      return;
    }
    setProfile(data as Profile);
    setToast(t.common.saved);
  }

  // Alarm an/aus – steht in den Konto-Daten, damit auch der Wecker auf dem Server es weiß.
  async function saveAlarm(on: boolean) {
    setAlarmBusy(true);
    setError(null);
    const { error: saveError } = await createClient().auth.updateUser({ data: { alarm_enabled: on } });
    setAlarmBusy(false);
    if (saveError) {
      setError(t.common.error);
      return;
    }
    if (!on) {
      stopPreview.current?.();
      setPreviewing(false);
    }
    setAlarmEnabled(on);
    setToast(t.common.saved);
  }

  // Name für die Begrüßung – freiwillig, steht in den Konto-Daten.
  async function saveName(value: string) {
    const name = value.trim().replace(/\s+/g, " ").slice(0, 30);
    if (name === displayName) return;
    setError(null);
    const { error: saveError } = await createClient().auth.updateUser({ data: { display_name: name } });
    if (saveError) {
      setError(t.common.error);
      return;
    }
    setDisplayName(name);
    setToast(t.common.saved);
  }

  // Alarm-Ton zum Probehören (der Klick erlaubt dem Handy, den Ton abzuspielen).
  function toggleSoundPreview() {
    if (stopPreview.current) {
      stopPreview.current();
      stopPreview.current = null;
      setPreviewing(false);
      return;
    }
    unlockAlarmSound();
    const stop = startAlarmSound();
    const timer = window.setTimeout(() => {
      stop();
      stopPreview.current = null;
      setPreviewing(false);
    }, 9000);
    stopPreview.current = () => {
      window.clearTimeout(timer);
      stop();
    };
    setPreviewing(true);
  }

  // Ton stoppen, wenn man die Seite verlässt.
  useEffect(() => () => stopPreview.current?.(), []);

  // Wichtig: enablePush() muss direkt hier im Klick starten (siehe lib/push/client.ts).
  async function turnOnPush() {
    setPushBusy(true);
    setPushNote(null);
    setError(null);
    try {
      const result = await enablePush();
      if (result === "dismissed") {
        setPushNote(t.notify.dismissed);
        setPush("off");
      } else {
        setPush(result);
      }
    } catch {
      setError(t.notify.failed);
    } finally {
      setPushBusy(false);
    }
  }

  async function sendTest() {
    const res = await fetch("/api/push/test", { method: "POST" }).catch(() => null);
    setToast(res?.ok ? t.notify.testSent : t.notify.testFailed);
  }

  async function exportData() {
    const db = createClient();
    const [profileRes, goals, tasks, answers] = await Promise.all([
      db.from("profiles").select("*").single(),
      db.from("goals").select("*"),
      db.from("tasks").select("*"),
      db.from("questionnaire_answers").select("*"),
    ]);
    // In questionnaire_answers liegen auch Board, Timer/Zähler und Fokus-Zeiten (siehe src/lib/docs.ts).
    const docs = (answers.data ?? []) as { answers: { kind?: string } }[];
    const ofKind = (kind?: string) => docs.filter((d) => d.answers.kind === kind);
    const data = {
      exported_at: new Date().toISOString(),
      profile: profileRes.data,
      goals: goals.data,
      tasks: tasks.data,
      questionnaire_answers: ofKind(undefined),
      board: ofKind("board"),
      timers_and_counters: ofKind("target"),
      focus_times: ofKind("focus"),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `laurive-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function logout() {
    await createClient().auth.signOut();
    router.replace("/welcome");
  }

  return (
    <div className="space-y-6">
      <Display className="text-[52px]">{t.settings.title}</Display>
      <ErrorText>{error}</ErrorText>

      <div id="name">
        <SectionTitle>{t.settings.you}</SectionTitle>
        <Card>
          <Field
            label={t.settings.name}
            placeholder={t.settings.namePlaceholder}
            hint={t.settings.nameHint}
            defaultValue={displayName}
            maxLength={30}
            autoComplete="given-name"
            onBlur={(e) => saveName(e.target.value)}
          />
        </Card>
      </div>

      <div>
        <SectionTitle>{t.settings.reminders}</SectionTitle>
        <Card className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={t.settings.planningTime}
              type="time"
              defaultValue={profile.planning_time.slice(0, 5)}
              onBlur={(e) => e.target.value && e.target.value !== profile.planning_time.slice(0, 5) && save({ planning_time: e.target.value })}
            />
            <Field
              label={t.settings.reviewTime}
              type="time"
              defaultValue={profile.review_time.slice(0, 5)}
              onBlur={(e) => e.target.value && e.target.value !== profile.review_time.slice(0, 5) && save({ review_time: e.target.value })}
            />
          </div>
          {/* Was die beiden Uhrzeiten bedeuten (Louis wusste es nicht – andere dann auch nicht) */}
          <div className="-mt-1 space-y-1 text-[13px] leading-relaxed text-ink-faint">
            <p>
              <span className="font-medium text-ink-soft">{t.settings.planningTime}:</span> {t.settings.planningHint}
            </p>
            <p>
              <span className="font-medium text-ink-soft">{t.settings.reviewTime}:</span> {t.settings.reviewHint}
            </p>
          </div>
          <SelectField
            label={t.settings.timezone}
            value={profile.timezone}
            options={zones.map((z) => ({ value: z, label: z.replace(/_/g, " ") }))}
            onChange={(v) => save({ timezone: v })}
          />
          <div className="flex items-start justify-between gap-4 border-t border-line-soft pt-4">
            <div className="min-w-0">
              <p className="text-[15px] font-medium">{t.settings.alarm}</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-ink-faint">{t.settings.alarmSwitchHint}</p>
            </div>
            <Switch checked={alarmEnabled} onChange={saveAlarm} label={t.settings.alarm} disabled={alarmBusy} />
          </div>
          {alarmEnabled && (
            <Button variant="secondary" size="sm" onClick={toggleSoundPreview}>
              {previewing ? t.settings.stopAlarm : t.settings.hearAlarm}
            </Button>
          )}
          <div className="grid grid-cols-2 gap-3">
            <SelectField
              label={alarmEnabled ? t.settings.nagInterval : t.settings.nagIntervalGentle}
              value={String(profile.nag_interval_minutes)}
              options={withCurrent(INTERVALS, profile.nag_interval_minutes).map((n) => ({ value: String(n), label: t.settings.minutes(n) }))}
              onChange={(v) => save({ nag_interval_minutes: Number(v) })}
            />
            <SelectField
              label={t.settings.nagMax}
              value={String(profile.nag_max)}
              options={withCurrent(MAXES, profile.nag_max).map((n) => ({ value: String(n), label: t.settings.times(n) }))}
              onChange={(v) => save({ nag_max: Number(v) })}
            />
          </div>
          <p className="text-[13px] leading-relaxed text-ink-faint">
            {alarmEnabled ? t.settings.alarmHint(profile.nag_interval_minutes) : t.settings.gentleHint(profile.nag_interval_minutes)}
          </p>
          {alarmEnabled && <p className="text-[13px] leading-relaxed text-ink-faint">{t.settings.closedNote}</p>}
        </Card>
      </div>

      <div>
        <SectionTitle>{t.settings.notifications}</SectionTitle>
        <Card className="space-y-3">
          {push === "on" && (
            <p className="flex items-center gap-2.5 text-[15px]">
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              {t.notify.on}
            </p>
          )}
          {push === "off" && <p className="text-[15px] text-ink-soft">{t.notify.off}</p>}
          {push === "denied" && <Notice>{t.notify.denied}</Notice>}
          {push === "unsupported" && <Notice>{t.notify.unsupported}</Notice>}
          {push === "needs-install" && <Notice>{t.notify.needsInstall}</Notice>}
          {pushBusy && <Notice>{t.notify.waiting}</Notice>}
          {!pushBusy && pushNote && <Notice>{pushNote}</Notice>}
          {push === "off" && (
            <Button className="w-full" disabled={pushBusy} onClick={turnOnPush}>
              {pushBusy ? t.notify.turningOn : t.settings.turnOn}
            </Button>
          )}
          {push === "on" && (
            <Button variant="secondary" className="w-full" onClick={sendTest}>
              {t.notify.test}
            </Button>
          )}
          <Button variant="ghost" className="w-full" onClick={() => setSheet("install")}>
            {t.settings.installApp}
          </Button>
        </Card>
      </div>

      <div>
        <SectionTitle>{t.settings.account}</SectionTitle>
        <Card className="space-y-2">
          <p className="pb-2 text-[14px] text-ink-soft">{t.settings.signedInAs(profile.username)}</p>
          <Button variant="secondary" className="w-full" onClick={() => setSheet("password")}>
            {t.settings.changePassword}
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => window.confirm(t.settings.newCodesConfirm) && setSheet("codes")}>
            {t.settings.newCodes}
          </Button>
          <Button variant="secondary" className="w-full" onClick={exportData}>
            {t.settings.export}
          </Button>
          <Button variant="secondary" className="w-full" onClick={logout}>
            {t.settings.logout}
          </Button>
          <Button variant="ghost" className="w-full text-danger hover:text-danger" onClick={() => setSheet("delete")}>
            {t.settings.deleteAccount}
          </Button>
        </Card>
      </div>

      <div>
        <SectionTitle>{t.settings.feedback}</SectionTitle>
        <Card className="space-y-3">
          <p className="text-[14px] text-ink-soft">{t.feedback.settingsHint}</p>
          <Button variant="secondary" className="w-full" onClick={() => setSheet("feedback")}>
            {t.feedback.settingsButton}
          </Button>
        </Card>
      </div>

      <div>
        <SectionTitle>{t.settings.legal}</SectionTitle>
        <Card className="flex gap-6 text-[14px]">
          <Link href="/privacy" className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
            {t.settings.privacy}
          </Link>
          <Link href="/imprint" className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
            {t.settings.imprint}
          </Link>
        </Card>
      </div>

      <Sheet open={sheet === "install"} onClose={() => setSheet(null)} title={t.settings.installApp}>
        <InstallGuide />
      </Sheet>
      {sheet === "password" && <PasswordSheet onClose={() => setSheet(null)} onDone={() => setToast(t.settings.passwordChanged)} />}
      {sheet === "codes" && <CodesSheet username={profile.username} onClose={() => setSheet(null)} />}
      {sheet === "delete" && <DeleteSheet username={profile.username} onClose={() => setSheet(null)} />}
      {sheet === "feedback" && (
        <FeedbackSheet
          onClose={() => setSheet(null)}
          onSent={() => {
            setSheet(null);
            setToast(t.feedback.thanks);
          }}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function PasswordSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (password.length < MIN_PASSWORD_LENGTH) return setError(t.auth.errors.passwordShort);
    setBusy(true);
    const { error: updateError } = await createClient().auth.updateUser({ password });
    setBusy(false);
    if (updateError) return setError(t.common.error);
    onDone();
    onClose();
  }

  return (
    <Sheet open onClose={onClose} title={t.settings.changePassword}>
      <div className="space-y-4">
        <Field
          label={t.settings.newPassword}
          hint={t.auth.passwordHint}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <ErrorText>{error}</ErrorText>
        <Button className="w-full" disabled={busy} onClick={submit}>
          {t.common.save}
        </Button>
      </div>
    </Sheet>
  );
}

function CodesSheet({ username, onClose }: { username: string; onClose: () => void }) {
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/recovery-codes", { method: "POST" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        setCodes((await res.json()).codes);
      })
      .catch(() => setError(t.common.error));
  }, []);

  return (
    <Sheet open onClose={() => codes === null && onClose()} title={t.settings.newCodes}>
      {error ? (
        <ErrorText>{error}</ErrorText>
      ) : codes ? (
        <div className="max-h-[75dvh] overflow-y-auto">
          <RecoveryCodes codes={codes} username={username} onConfirmed={onClose} />
        </div>
      ) : (
        <p className="py-6 text-center text-ink-soft">{t.common.loading}</p>
      )}
    </Sheet>
  );
}

function DeleteSheet({ username, onClose }: { username: string; onClose: () => void }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/account/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm }),
    }).catch(() => null);
    if (!res?.ok) {
      setBusy(false);
      setError(t.common.error);
      return;
    }
    await createClient().auth.signOut().catch(() => {});
    router.replace("/welcome");
  }

  return (
    <Sheet open onClose={onClose} title={t.settings.deleteAccount}>
      <div className="space-y-4">
        <p>{t.settings.deleteText}</p>
        <Field
          label={t.settings.deleteType(username)}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
        />
        <ErrorText>{error}</ErrorText>
        <Button variant="danger" className="w-full" disabled={busy || confirm.trim().toLowerCase() !== username} onClick={remove}>
          {t.settings.deleteButton}
        </Button>
      </div>
    </Sheet>
  );
}
