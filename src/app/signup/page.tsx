"use client";
// Registrieren: Benutzername + Passwort → Konto anlegen → Codes anzeigen → Einrichtung.

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PublicPage } from "@/components/PublicPage";
import { RecoveryCodes } from "@/components/RecoveryCodes";
import { Button, ButtonLink, ErrorText, Field } from "@/components/ui";
import { MIN_PASSWORD_LENGTH, isValidUsername, normalizeUsername, usernameToEmail } from "@/lib/auth/username";
import { createClient } from "@/lib/supabase/client";
import { deviceTimeZone } from "@/lib/time";
import { t } from "@/messages/en";

type ErrorKey = keyof typeof t.auth.errors;

export default function SignupPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const name = normalizeUsername(username);
    if (!isValidUsername(name)) return setError(t.auth.errors.usernameInvalid);
    if (password.length < MIN_PASSWORD_LENGTH) return setError(t.auth.errors.passwordShort);
    if (password !== confirm) return setError(t.auth.errors.passwordMismatch);

    setBusy(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: name, password, timezone: deviceTimeZone() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const key = body.error as ErrorKey;
        setError(t.auth.errors[key] ?? t.common.error);
        return;
      }
      const { error: loginError } = await createClient().auth.signInWithPassword({
        email: usernameToEmail(name),
        password,
      });
      if (loginError) {
        setError(t.common.error);
        return;
      }
      setCodes(body.codes as string[]);
    } catch {
      setError(t.common.offline);
    } finally {
      setBusy(false);
    }
  }

  if (codes) {
    return (
      <PublicPage redirectIfSignedIn={false}>
        <RecoveryCodes codes={codes} username={normalizeUsername(username)} onConfirmed={() => router.replace("/setup")} />
      </PublicPage>
    );
  }

  return (
    <PublicPage>
      <form onSubmit={submit} className="flex flex-1 flex-col gap-5">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">{t.auth.signupTitle}</h1>
          <p className="text-zinc-600 dark:text-zinc-400">{t.auth.signupNoEmail}</p>
        </div>
        <Field
          label={t.auth.username}
          hint={t.auth.usernameHint}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
        />
        <Field
          label={t.auth.password}
          hint={t.auth.passwordHint}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          required
        />
        <Field
          label={t.auth.confirmPassword}
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
          required
        />
        <ErrorText>{error}</ErrorText>
        <div className="mt-auto space-y-3 pt-4">
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? t.auth.creating : t.auth.createAccount}
          </Button>
          <ButtonLink href="/login" variant="ghost" className="w-full">
            {t.auth.toLogin}
          </ButtonLink>
        </div>
      </form>
    </PublicPage>
  );
}
