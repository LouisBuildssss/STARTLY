"use client";
// Einstellungen: lauter kurze Zeilen – links, was es ist, rechts der Wert, den man gleich dort ändert.
// Seltenes (Passwort, Codes, Export, Löschen) steckt im Fenster "Account".

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/AppShell";
import { FeedbackSheet } from "@/components/FeedbackSheet";
import { InstallGuide } from "@/components/InstallGuide";
import { RecoveryCodes } from "@/components/RecoveryCodes";
import { Unfold } from "@/components/motion";
import { Button, Choice, Display, ErrorText, Field, Icon, Notice, Section, Sheet, Switch, Toast, icons, inputBase } from "@/components/ui";
import { startAlarmSound, unlockAlarmSound } from "@/lib/alarmSound";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/username";
import { enablePush, getPushState, type PushState } from "@/lib/push/client";
import { createClient } from "@/lib/supabase/client";
import { chooseTheme, useTheme, type ThemeChoice } from "@/lib/theme";
import { clearThoughts } from "@/lib/thoughts";
import type { Profile } from "@/lib/types";
import { t } from "@/messages/en";

const INTERVALS = [5, 10, 15, 30];
const MAXES = [3, 5, 10];

const THEMES: ThemeChoice[] = ["light", "dark", "auto"];
const themeIcons: Record<ThemeChoice, string> = { light: icons.sun, dark: icons.moon, auto: icons.auto };

/** Alles rechts ist gleich breit – so entsteht eine ruhige Spalte. */
const control = "w-[104px] shrink-0";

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
  const theme = useTheme();
  const [alarmBusy, setAlarmBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const stopPreview = useRef<(() => void) | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [push, setPush] = useState<PushState | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNote, setPushNote] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | "account" | "install" | "password" | "codes" | "delete" | "feedback">(null);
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
    // In questionnaire_answers liegen auch Board, Gewohnheiten, Timer/Zähler und Fokus-Zeiten (siehe src/lib/docs.ts).
    const docs = (answers.data ?? []) as { answers: { kind?: string } }[];
    const ofKind = (kind?: string) => docs.filter((d) => d.answers.kind === kind);
    const data = {
      exported_at: new Date().toISOString(),
      profile: profileRes.data,
      goals: goals.data,
      tasks: tasks.data,
      habits: ofKind("habit"),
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

  const themeIndex = THEMES.indexOf(theme);
  const pushProblem = push === "denied" ? t.notify.denied : push === "unsupported" ? t.notify.unsupported : null;

  return (
    <div className="page space-y-8">
      <Display>{t.settings.title}</Display>
      <ErrorText>{error}</ErrorText>

      <Section title={t.settings.look}>
        <Choice
          wide
          options={THEMES.map((x) => ({ label: t.settings.themes[x], icon: <Icon d={themeIcons[x]} /> }))}
          index={themeIndex}
          onPick={(i, e) => {
            const box = e.currentTarget.getBoundingClientRect();
            chooseTheme(THEMES[i], { x: e.clientX || box.left + box.width / 2, y: e.clientY || box.top + box.height / 2 });
          }}
        />
        <p className="mt-3 text-[15px] text-ink-faint">{t.settings.themeHint}</p>
      </Section>

      <Section title={t.settings.reminders}>
        <Row
          label={t.settings.notifications}
          hint={push === "on" ? t.notify.on : push === "denied" ? t.notify.blocked : push ? t.notify.off : undefined}
        >
          {push === "on" && (
            <Button variant="secondary" size="sm" className={control} onClick={sendTest}>
              {t.settings.test}
            </Button>
          )}
          {push === "off" && (
            <Button size="sm" className={control} disabled={pushBusy} onClick={turnOnPush}>
              {t.settings.turnOn}
            </Button>
          )}
          {push === "needs-install" && (
            <Button size="sm" className={control} onClick={() => setSheet("install")}>
              {t.settings.install}
            </Button>
          )}
        </Row>
        {(pushBusy || pushNote || pushProblem || push === "needs-install") && (
          <div className="py-2">
            <Notice>{pushBusy ? t.notify.waiting : (pushNote ?? pushProblem ?? t.notify.needsInstall)}</Notice>
          </div>
        )}
        <Row label={t.settings.alarm} hint={t.settings.alarmSwitchHint}>
          <Switch checked={alarmEnabled} onChange={saveAlarm} label={t.settings.alarm} disabled={alarmBusy} />
        </Row>
        <Unfold open={alarmEnabled}>
          <Row label={t.settings.alarmSound} hint={t.settings.alarmSoundHint}>
            <Button variant="secondary" size="sm" className={control} onClick={toggleSoundPreview}>
              {previewing ? t.settings.stopAlarm : t.settings.hearAlarm}
            </Button>
          </Row>
        </Unfold>
        <Row as="label" label={alarmEnabled ? t.settings.nagInterval : t.settings.nagIntervalGentle} hint={t.settings.nagHint}>
          <Select
            value={String(profile.nag_interval_minutes)}
            options={withCurrent(INTERVALS, profile.nag_interval_minutes).map((n) => ({ value: String(n), label: t.settings.minutes(n) }))}
            onChange={(v) => save({ nag_interval_minutes: Number(v) })}
          />
        </Row>
        <Row as="label" label={t.settings.nagMax} hint={t.settings.nagMaxHint}>
          <Select
            value={String(profile.nag_max)}
            options={withCurrent(MAXES, profile.nag_max).map((n) => ({ value: String(n), label: t.settings.times(n) }))}
            onChange={(v) => save({ nag_max: Number(v) })}
          />
        </Row>
      </Section>

      <Section title={t.settings.dailyTimes}>
        <Row as="label" label={t.settings.planningTime} hint={t.settings.planningHint}>
          <input
            type="time"
            className={`${inputBase} h-10 ${control}`}
            defaultValue={profile.planning_time.slice(0, 5)}
            onBlur={(e) =>
              e.target.value && e.target.value !== profile.planning_time.slice(0, 5) && save({ planning_time: e.target.value })
            }
          />
        </Row>
        <Row as="label" label={t.settings.reviewTime} hint={t.settings.reviewHint}>
          <input
            type="time"
            className={`${inputBase} h-10 ${control}`}
            defaultValue={profile.review_time.slice(0, 5)}
            onBlur={(e) => e.target.value && e.target.value !== profile.review_time.slice(0, 5) && save({ review_time: e.target.value })}
          />
        </Row>
        <Row as="label" label={t.settings.timezone}>
          <Select
            wide
            value={profile.timezone}
            options={zones.map((z) => ({ value: z, label: z.replace(/_/g, " ") }))}
            onChange={(v) => save({ timezone: v })}
          />
        </Row>
      </Section>

      <Section title={t.settings.you}>
        <div id="name" className="scroll-mt-24">
          <Row as="label" label={t.settings.name} hint={t.settings.nameHint}>
            <input
              className={`${inputBase} h-10 w-40 shrink-0`}
              placeholder={t.settings.namePlaceholder}
              defaultValue={displayName}
              maxLength={30}
              autoComplete="given-name"
              onBlur={(e) => saveName(e.target.value)}
            />
          </Row>
        </div>
        <RowButton label={t.settings.account} hint={t.settings.accountHint} value={profile.username} onClick={() => setSheet("account")} />
      </Section>

      <Section title={t.app.name}>
        <RowButton label={t.settings.installApp} onClick={() => setSheet("install")} />
        <RowButton label={t.feedback.settingsButton} hint={t.feedback.settingsHint} onClick={() => setSheet("feedback")} />
        <div className="mt-4 flex gap-6 text-[15px]">
          <Link href="/privacy" className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
            {t.settings.privacy}
          </Link>
          <Link href="/imprint" className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
            {t.settings.imprint}
          </Link>
        </div>
      </Section>

      <Sheet open={sheet === "account"} onClose={() => setSheet(null)} title={t.settings.account}>
        <p className="-mt-2 pb-3 text-[15px] text-ink-soft">{t.settings.signedInAs(profile.username)}</p>
        <RowButton label={t.settings.changePassword} onClick={() => setSheet("password")} />
        <RowButton
          label={t.settings.newCodes}
          hint={t.settings.newCodesHint}
          onClick={() => window.confirm(t.settings.newCodesConfirm) && setSheet("codes")}
        />
        <RowButton label={t.settings.export} hint={t.settings.exportHint} onClick={exportData} />
        <RowButton label={t.settings.deleteAccount} onClick={() => setSheet("delete")} />
        <Button variant="secondary" className="mt-5 w-full" onClick={logout}>
          {t.settings.logout}
        </Button>
      </Sheet>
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

/** Eine Zeile: links Name und kurze Erklärung, rechts der Wert. as="label" → Antippen links öffnet das Feld. */
function Row({ as: Tag = "div", label, hint, children }: { as?: "div" | "label"; label: string; hint?: string; children?: ReactNode }) {
  return (
    <Tag className="flex min-h-14 items-center justify-between gap-4 py-2">
      <RowText label={label} hint={hint} />
      {children}
    </Tag>
  );
}

/** Eine Zeile, die etwas öffnet. Die Tinte läuft über die ganze Breite. */
function RowButton({ label, hint, value, onClick }: { label: string; hint?: string; value?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      data-ink="click"
      onClick={onClick}
      className="-mx-5 flex min-h-14 w-[calc(100%+2.5rem)] items-center justify-between gap-4 bg-canvas px-5 py-2 text-left"
    >
      <RowText label={label} hint={hint} />
      <span className="flex min-w-0 shrink-0 items-center gap-1.5 text-[15px] text-ink-soft">
        {value && <span className="max-w-32 truncate">{value}</span>}
        <Icon d={icons.chevronRight} />
      </span>
    </button>
  );
}

function RowText({ label, hint }: { label: string; hint?: string }) {
  return (
    <span className="min-w-0">
      <span className="block font-display text-[21px] leading-[1.15]">{label}</span>
      {hint && <span className="mt-0.5 block text-[15px] leading-snug text-ink-faint">{hint}</span>}
    </span>
  );
}

function Select({
  value,
  options,
  onChange,
  wide = false,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  wide?: boolean;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputBase} h-10 truncate pr-5 ${wide ? "w-40 shrink-0" : control}`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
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
  const { userId } = useSession();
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
    clearThoughts(userId); // die Gedanken liegen nur auf diesem Gerät
    await createClient()
      .auth.signOut()
      .catch(() => {});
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
        <Button className="w-full" disabled={busy || confirm.trim().toLowerCase() !== username} onClick={remove}>
          {t.settings.deleteButton}
        </Button>
      </div>
    </Sheet>
  );
}
