"use client";
// Einstellungen → "Buddy": eigenen Code zeigen, Code eines Freundes eingeben, Verbindung trennen.

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button, Card, ErrorText, SectionTitle, Spinner, inputBase } from "@/components/ui";
import { t } from "@/messages/en";

type Status = { code: string; buddy: { username: string } | null };

export function BuddySection() {
  const [status, setStatus] = useState<Status | null>(null);
  const [friendCode, setFriendCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/buddy/status", { method: "POST" }).catch(() => null);
    if (!res?.ok) {
      setError(t.common.error);
      return;
    }
    setStatus(await res.json());
  }, []);

  useEffect(() => {
    // Beim Öffnen der Einstellungen einmal laden.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function connect(e: FormEvent) {
    e.preventDefault();
    if (!friendCode.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/buddy/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: friendCode }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const key = body.error as keyof typeof t.buddy.errors;
        setError(t.buddy.errors[key] ?? t.common.error);
        return;
      }
      setFriendCode("");
      await load();
    } catch {
      setError(t.common.offline);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(t.buddy.removeConfirm)) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/buddy/remove", { method: "POST" }).catch(() => null);
    if (!res?.ok) setError(t.common.error);
    await load();
    setBusy(false);
  }

  async function copyCode() {
    if (!status) return;
    try {
      await navigator.clipboard.writeText(status.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Kopieren nicht möglich – der Code steht ja gut lesbar da.
    }
  }

  return (
    <div>
      <SectionTitle>{t.buddy.title}</SectionTitle>
      <Card className="space-y-4">
        {!status ? (
          error ? <ErrorText>{error}</ErrorText> : <Spinner />
        ) : status.buddy ? (
          <>
            <div className="space-y-1.5">
              <p className="text-[17px] font-medium">{t.buddy.current(status.buddy.username)}</p>
              <p className="text-[14px] leading-relaxed text-ink-soft">{t.buddy.currentText}</p>
            </div>
            <p className="text-[13px] leading-relaxed text-ink-faint">{t.buddy.privacyNote}</p>
            <ErrorText>{error}</ErrorText>
            <Button variant="ghost" className="w-full text-danger hover:text-danger" disabled={busy} onClick={remove}>
              {t.buddy.remove}
            </Button>
          </>
        ) : (
          <>
            <p className="text-[14px] leading-relaxed text-ink-soft">{t.buddy.intro}</p>

            <div className="space-y-2">
              <p className="text-[13px] font-medium text-ink-soft">{t.buddy.yourCode}</p>
              <div className="flex gap-2">
                <p className="flex h-12 flex-1 select-all items-center justify-center rounded-2xl border border-line bg-canvas font-mono text-[20px] font-medium tracking-[0.25em]">
                  {status.code}
                </p>
                <Button variant="secondary" className="h-12" onClick={copyCode}>
                  {copied ? t.buddy.copied : t.buddy.copyCode}
                </Button>
              </div>
              <p className="text-[12px] leading-relaxed text-ink-faint">{t.buddy.shareHint}</p>
            </div>

            <form onSubmit={connect} className="space-y-2">
              <label htmlFor="friend-code" className="block text-[13px] font-medium text-ink-soft">
                {t.buddy.friendCode}
              </label>
              <div className="flex gap-2">
                <input
                  id="friend-code"
                  value={friendCode}
                  onChange={(e) => setFriendCode(e.target.value.toUpperCase())}
                  placeholder={t.buddy.friendCodePlaceholder}
                  maxLength={12}
                  autoCapitalize="characters"
                  autoComplete="off"
                  className={`${inputBase} h-12 min-w-0 flex-1 bg-canvas px-4 font-mono tracking-[0.15em]`}
                />
                <Button type="submit" className="h-12" disabled={busy || !friendCode.trim()}>
                  {busy ? t.buddy.connecting : t.buddy.connect}
                </Button>
              </div>
            </form>

            <p className="text-[12px] leading-relaxed text-ink-faint">{t.buddy.privacyNote}</p>
            <ErrorText>{error}</ErrorText>
          </>
        )}
      </Card>
    </div>
  );
}
