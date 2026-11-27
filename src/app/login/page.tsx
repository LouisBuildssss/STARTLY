"use client";
// Anmelden mit Benutzername + Passwort.

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PublicPage } from "@/components/PublicPage";
import { Button, ButtonLink, ErrorText, Field } from "@/components/ui";
import { normalizeUsername, usernameToEmail } from "@/lib/auth/username";
import { createClient } from "@/lib/supabase/client";
import { t } from "@/messages/en";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { error: loginError } = await createClient().auth.signInWithPassword({
        email: usernameToEmail(normalizeUsername(username)),
        password,
      });
      if (loginError) {
        setError(loginError.status === 429 ? t.auth.errors.tooMany : t.auth.errors.wrongLogin);
        return;
      }
      router.replace("/today");
    } catch {
      setError(t.common.offline);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PublicPage>
      <form onSubmit={submit} className="flex flex-1 flex-col gap-5">
        <h1 className="text-3xl font-bold tracking-tight">{t.auth.loginTitle}</h1>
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
          label={t.auth.password}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
        <ErrorText>{error}</ErrorText>
        <ButtonLink href="/recover" variant="ghost" size="sm" className="self-start">
          {t.auth.forgot}
        </ButtonLink>
        <div className="mt-auto space-y-3 pt-4">
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? t.auth.loggingIn : t.auth.login}
          </Button>
          <ButtonLink href="/signup" variant="ghost" className="w-full">
            {t.auth.toSignup}
          </ButtonLink>
        </div>
      </form>
    </PublicPage>
  );
}
