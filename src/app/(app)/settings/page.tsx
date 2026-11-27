"use client";
// Einstellungen: Uhrzeiten, Zeitzone, Nachhaken, Mitteilungen, Konto, Rechtliches.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/AppShell";
import { InstallGuide } from "@/components/InstallGuide";
import { RecoveryCodes } from "@/components/RecoveryCodes";
import { Button, Card, ErrorText, Field, Notice, SectionTitle, Sheet, Toast } from "@/components/ui";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/username";
import { enablePush, getPushState, type PushState } from "@/lib/push/client";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { t } from "@/messages/en";

const INTERVALS = [5, 10, 15, 20, 30];
const MAXES = [1, 2, 3, 4, 5];

function timeZones(current: string): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  const list = intl.supportedValuesOf?.("timeZone") ?? [];
  return list.includes(current) ? list : [current, ...list];
}

export default function SettingsPage() {
  const router = useRouter();
  const { userId, profile, setProfile } = useSession();
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [push, setPush] = useState<PushState | null>(null);
  const [sheet, setSheet] = useState<null | "install" | "password" | "codes" | "delete">(null);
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

  async function turnOnPush() {
    try {
      setPush(await enablePush());
    } catch {
      setError(t.common.error);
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
    const data = {
      exported_at: new Date().toISOString(),
      profile: profileRes.data,
      goals: goals.data,
      tasks: tasks.data,
      questionnaire_answers: answers.data,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `startly-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function logout() {
    await createClient().auth.signOut();
    router.replace("/welcome");
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">{t.settings.title}</h1>
      <ErrorText>{error}</ErrorText>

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
          <Select
            label={t.settings.timezone}
            value={profile.timezone}
            options={zones.map((z) => ({ value: z, label: z.replace(/_/g, " ") }))}
            onChange={(v) => save({ timezone: v })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label={t.settings.nagInterval}
              value={String(profile.nag_interval_minutes)}
              options={INTERVALS.map((n) => ({ value: String(n), label: t.settings.minutes(n) }))}
              onChange={(v) => save({ nag_interval_minutes: Number(v) })}
            />
            <Select
              label={t.settings.nagMax}
              value={String(profile.nag_max)}
              options={MAXES.map((n) => ({ value: String(n), label: t.settings.times(n) }))}
              onChange={(v) => save({ nag_max: Number(v) })}
            />
          </div>
        </Card>
      </div>

      <div>
        <SectionTitle>{t.settings.notifications}</SectionTitle>
        <Card className="space-y-3">
          {push === "on" && <p className="font-medium text-emerald-600">✓ {t.notify.on}</p>}
          {push === "off" && <p className="text-zinc-600 dark:text-zinc-400">{t.notify.off}</p>}
          {push === "denied" && <Notice>{t.notify.denied}</Notice>}
          {push === "unsupported" && <Notice>{t.notify.unsupported}</Notice>}
          {push === "needs-install" && <Notice>{t.notify.needsInstall}</Notice>}
          {push === "off" && (
            <Button className="w-full" onClick={turnOnPush}>
              {t.settings.turnOn}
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
          <p className="pb-2 text-sm text-zinc-500">{t.settings.signedInAs(profile.username)}</p>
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
          <Button variant="ghost" className="w-full text-red-600 dark:text-red-400" onClick={() => setSheet("delete")}>
            {t.settings.deleteAccount}
          </Button>
        </Card>
      </div>

      <div>
        <SectionTitle>{t.settings.legal}</SectionTitle>
        <Card className="flex gap-4 text-sm">
          <Link href="/privacy" className="text-indigo-600 underline dark:text-indigo-400">
            {t.settings.privacy}
          </Link>
          <Link href="/imprint" className="text-indigo-600 underline dark:text-indigo-400">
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

      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 w-full rounded-xl border border-zinc-300 bg-white px-3 dark:border-zinc-700 dark:bg-zinc-900"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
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
        <p className="py-6 text-center text-zinc-500">{t.common.loading}</p>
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
