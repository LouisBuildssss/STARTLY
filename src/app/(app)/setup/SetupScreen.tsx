"use client";
// Einrichtung nach dem Registrieren:
// 1. Uhrzeiten für Planung und Rückblick
// 2. App installieren (falls noch nicht)
// 3. Mitteilungen einschalten
// 4. Nur wenn die KI an ist: Zielvorschläge per Fragebogen

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/AppShell";
import { InstallGuide } from "@/components/InstallGuide";
import { Button, Display, ErrorText, Field, Icon, IconBadge, Notice, icons } from "@/components/ui";
import { isStandalone } from "@/lib/platform";
import { enablePush, getPushState, type PushState } from "@/lib/push/client";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { t } from "@/messages/en";

type Step = "times" | "install" | "notify" | "ideas";

export function SetupScreen({ aiEnabled }: { aiEnabled: boolean }) {
  const router = useRouter();
  const { userId, profile, setProfile } = useSession();
  const [step, setStep] = useState<Step>("times");
  const [planning, setPlanning] = useState(profile.planning_time.slice(0, 5));
  const [review, setReview] = useState(profile.review_time.slice(0, 5));
  const [pushState, setPushState] = useState<PushState | null>(null);
  const [pushNote, setPushNote] = useState<string | null>(null);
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

  /** Nach den Mitteilungen: Zielvorschläge nur anbieten, wenn die KI an ist. */
  function afterNotify() {
    if (aiEnabled) setStep("ideas");
    else void finish("/today");
  }

  // Wichtig: enablePush() muss direkt hier im Klick starten (siehe lib/push/client.ts).
  async function turnOnPush() {
    setBusy(true);
    setError(null);
    setPushNote(null);
    try {
      const result = await enablePush();
      if (result === "dismissed") {
        setPushNote(t.notify.dismissed);
        setPushState("off");
      } else {
        setPushState(result);
        if (result === "on") afterNotify();
      }
    } catch {
      setError(t.notify.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[82dvh] flex-col">
      {step === "times" && (
        <>
          <div className="flex-1 space-y-6 pt-4">
            <div className="space-y-3">
              <Display>{t.setup.timesTitle}</Display>
              <p className="text-[15px] leading-relaxed text-ink-soft">{t.setup.timesText}</p>
            </div>
            <Field
              label={t.setup.planningTime}
              hint={t.settings.planningHint}
              type="time"
              value={planning}
              onChange={(e) => setPlanning(e.target.value)}
              required
            />
            <Field
              label={t.setup.reviewTime}
              hint={t.settings.reviewHint}
              type="time"
              value={review}
              onChange={(e) => setReview(e.target.value)}
              required
            />
            <p className="text-[13px] text-ink-faint">{t.setup.timezone(profile.timezone)}</p>
            <ErrorText>{error}</ErrorText>
          </div>
          <Button size="lg" className="w-full" disabled={busy || !planning || !review} onClick={saveTimes}>
            {t.common.continue}
          </Button>
        </>
      )}

      {step === "install" && (
        <>
          <div className="flex-1 pt-4">
            <InstallGuide />
          </div>
          <Button size="lg" className="w-full" onClick={() => setStep("notify")}>
            {t.common.continue}
          </Button>
        </>
      )}

      {step === "notify" && (
        <>
          <div className="flex-1 space-y-6 pt-4">
            <IconBadge>
              <Icon d={icons.bell} />
            </IconBadge>
            <div className="space-y-3">
              <Display>{t.setup.notifyTitle}</Display>
              <p className="text-[15px] leading-relaxed text-ink-soft">{t.setup.notifyText}</p>
            </div>
            {busy && <Notice>{t.notify.waiting}</Notice>}
            {!busy && pushNote && <Notice>{pushNote}</Notice>}
            {pushState === "denied" && <Notice>{t.notify.denied}</Notice>}
            {pushState === "unsupported" && <Notice>{t.notify.unsupported}</Notice>}
            {pushState === "needs-install" && <Notice>{t.notify.needsInstall}</Notice>}
            <ErrorText>{error}</ErrorText>
          </div>
          <div className="space-y-2">
            {pushState === "off" && (
              <Button size="lg" className="w-full" disabled={busy} onClick={turnOnPush}>
                {busy ? t.notify.turningOn : t.setup.notifyButton}
              </Button>
            )}
            <Button
              variant={pushState === "off" ? "ghost" : "primary"}
              size={pushState === "off" ? "md" : "lg"}
              className="w-full"
              disabled={busy}
              onClick={afterNotify}
            >
              {pushState === "off" ? t.setup.notifyLater : aiEnabled ? t.common.continue : t.setup.finish}
            </Button>
          </div>
        </>
      )}

      {step === "ideas" && (
        <>
          <div className="flex-1 space-y-6 pt-4">
            {pushState === "on" && <Notice>{t.notify.enabled}</Notice>}
            <IconBadge>
              <Icon d={icons.target} />
            </IconBadge>
            <div className="space-y-3">
              <Display>{t.setup.ideasTitle}</Display>
              <p className="text-[15px] leading-relaxed text-ink-soft">{t.setup.ideasText}</p>
            </div>
            <ErrorText>{error}</ErrorText>
          </div>
          <div className="space-y-2">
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
