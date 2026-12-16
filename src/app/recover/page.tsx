"use client";
// Passwort vergessen: Benutzername + Wiederherstellungscode + neues Passwort.

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PublicPage } from "@/components/PublicPage";
import { Button, Display, ErrorText, Field, Notice, PageHeader } from "@/components/ui";
import { MIN_PASSWORD_LENGTH, normalizeUsername, usernameToEmail } from "@/lib/auth/username";
import { createClient } from "@/lib/supabase/client";
import { t } from "@/messages/en";

export default function RecoverPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [codesLeft, setCodesLeft] = useState<number | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < MIN_PASSWORD_LENGTH) return setError(t.auth.errors.passwordShort);
    setBusy(true);
    try {
      const name = normalizeUsername(username);
      const res = await fetch("/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: name, code, newPassword: password }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (body.error === "tooMany") setError(t.auth.errors.tooMany);
        else if (body.error === "passwordShort") setError(t.auth.errors.passwordShort);
        else if (body.error === "recoverInvalid") setError(t.auth.recoverInvalid);
        else setError(t.common.error);
        return;
      }
      await createClient().auth.signInWithPassword({ email: usernameToEmail(name), password });
      setCodesLeft(body.codesLeft as number);
    } catch {
      setError(t.common.offline);
    } finally {
      setBusy(false);
    }
  }

  if (codesLeft !== null) {
    return (
      <PublicPage redirectIfSignedIn={false}>
        <div className="flex flex-1 flex-col justify-center gap-4">
          <Display>{t.settings.passwordChanged}</Display>
          <p className="text-[15px] text-ink-soft">{t.auth.codesLeft(codesLeft)}</p>
          {codesLeft <= 2 ? <Notice>{t.auth.lowCodes}</Notice> : null}
        </div>
        <Button size="lg" className="w-full" onClick={() => router.replace("/today")}>
          {t.common.continue}
        </Button>
      </PublicPage>
    );
  }

  return (
    <PublicPage>
      <PageHeader title={t.auth.recoverTitle} back="/login" />
      <form onSubmit={submit} className="flex flex-1 flex-col gap-5 pt-3">
        <p className="text-[15px] leading-relaxed text-ink-soft">{t.auth.recoverText}</p>
        <Field
          label={t.auth.username}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
        />
        <Field
          label={t.auth.recoveryCode}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="XXXX-XXXX-XXXX"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          className="[&_input]:font-mono"
          required
        />
        <Field
          label={t.auth.newPassword}
          hint={t.auth.passwordHint}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          required
        />
        <ErrorText>{error}</ErrorText>
        <div className="mt-auto pt-4">
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? t.common.saving : t.auth.setNewPassword}
          </Button>
        </div>
      </form>
    </PublicPage>
  );
}
