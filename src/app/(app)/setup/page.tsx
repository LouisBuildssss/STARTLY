"use client";
// Einrichtung nach dem Registrieren:
// 1. Uhrzeiten für Planung und Rückblick
// 2. App installieren (falls noch nicht)
// 3. Mitteilungen einschalten
// 4. Optional: Zielvorschläge per Fragebogen

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/AppShell";
import { InstallGuide } from "@/components/InstallGuide";
import { Button, ErrorText, Field, Notice } from "@/components/ui";
import { isStandalone } from "@/lib/platform";
import { enablePush, getPushState, type PushState } from "@/lib/push/client";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { t } from "@/messages/en";

type Step = "times" | "install" | "notify" | "ideas";

export default function SetupPage() {
  const router = useRouter();
  const { userId, profile, setProfile } = useSession();
  const [step, setStep] = useState<Step>("times");
  const [planning, setPlanning] = useState(profile.planning_time.slice(0, 5));
  const [review, setReview] = useState(profile.review_time.slice(0, 5));
  const [pushState, setPushState] = useState<PushState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getPushState().then(setPushState);
  }, [step]);

  async function save(patch: Partial<Profile>) {
    const { data, error: saveError } = await createClient()
      .from("profiles")
      .update(patch)
      .eq("id", userId)
      .select("*")
      .single();
    if (saveError) throw saveError;
    setProfile(data as Profile);
  }

  async function saveTimes() {
    setBusy(true);
    setError(null);
    try {
      await save({ planning_time: planning, review_time: review });
      setStep(isStandalone() ? "notify" : "install");
    } catch {
      setError(t.common.error);
    } finally {
      setBusy(false);
    }
  }

  async function turnOnPush() {
    setBusy(true);
    setError(null);
    try {
      const state = await enablePush();
      setPushState(state);
      if (state === "on") setStep("ideas");
    } catch {
      setError(t.common.error);
    } finally {
      setBusy(false);
    }
  }

  async function finish(next: string) {
    setBusy(true);
    try {
      await save({ onboarding_done: true });
      router.replace(next);
    } catch {
      setError(t.common.error);
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[80dvh] flex-col">
      {step === "times" && (
        <>
          <div className="flex-1 space-y-5 pt-6">
            <h1 className="text-2xl font-bold">{t.setup.timesTitle}</h1>
            <p className="text-zinc-600 dark:text-zinc-400">{t.setup.timesText}</p>
            <Field label={t.setup.planningTime} type="time" value={planning} onChange={(e) => setPlanning(e.target.value)} required />
            <Field label={t.setup.reviewTime} type="time" value={review} onChange={(e) => setReview(e.target.value)} required />
            <p className="text-sm text-zinc-500">{t.setup.timezone(profile.timezone)}</p>
            <ErrorText>{error}</ErrorText>
          </div>
          <Button size="lg" className="w-full" disabled={busy || !planning || !review} onClick={saveTimes}>
            {t.common.continue}
          </Button>
        </>
      )}

      {step === "install" && (
        <>
          <div className="flex-1 pt-6">
            <InstallGuide />
          </div>
          <div className="space-y-3">
            <Button size="lg" className="w-full" onClick={() => setStep("notify")}>
              {t.common.continue}
            </Button>
          </div>
        </>
      )}

      {step === "notify" && (
        <>
          <div className="flex-1 space-y-5 pt-6">
            <div className="text-5xl" aria-hidden="true">🔔</div>
            <h1 className="text-2xl font-bold">{t.setup.notifyTitle}</h1>
            <p className="text-zinc-600 dark:text-zinc-400">{t.setup.notifyText}</p>
            {pushState === "denied" && <Notice>{t.notify.denied}</Notice>}
            {pushState === "unsupported" && <Notice>{t.notify.unsupported}</Notice>}
            {pushState === "needs-install" && <Notice>{t.notify.needsInstall}</Notice>}
            <ErrorText>{error}</ErrorText>
          </div>
          <div className="space-y-3">
            {pushState === "off" && (
              <Button size="lg" className="w-full" disabled={busy} onClick={turnOnPush}>
                {t.setup.notifyButton}
              </Button>
            )}
            <Button variant="ghost" className="w-full" onClick={() => setStep("ideas")}>
              {pushState === "off" ? t.setup.notifyLater : t.common.continue}
            </Button>
          </div>
        </>
      )}

      {step === "ideas" && (
        <>
          <div className="flex-1 space-y-5 pt-6">
            {pushState === "on" && <Notice>{t.notify.enabled}</Notice>}
            <div className="text-5xl" aria-hidden="true">🎯</div>
            <h1 className="text-2xl font-bold">{t.setup.ideasTitle}</h1>
            <p className="text-zinc-600 dark:text-zinc-400">{t.setup.ideasText}</p>
            <ErrorText>{error}</ErrorText>
          </div>
          <div className="space-y-3">
            <Button size="lg" className="w-full" disabled={busy} onClick={() => finish("/ideas")}>
              {t.setup.ideasStart}
            </Button>
            <Button variant="ghost" className="w-full" disabled={busy} onClick={() => finish("/today")}>
              {t.setup.finish}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
