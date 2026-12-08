"use client";
// Willkommen.
// Auf dem Handy im Browser (noch nicht installiert): ZUERST die Installations-Anleitung –
// so landen neue Leute direkt bei dem, was sie brauchen. Auf dem iPhone braucht die
// installierte App außerdem einen eigenen Login, deshalb erst installieren, dann registrieren.
// Installiert oder am Computer: 3 kurze Bildschirme, was die App macht.

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { InstallGuide } from "@/components/InstallGuide";
import { LaurelWreath } from "@/components/LaurelWreath";
import { PublicPage } from "@/components/PublicPage";
import { Button, ButtonLink } from "@/components/ui";
import { isMobile, isStandalone } from "@/lib/platform";
import { t } from "@/messages/en";

const noop = () => () => {};

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-primary text-on-primary">
        <LaurelWreath className="h-7 w-7" strokeScale={1.3} />
      </span>
      <span className="font-display text-[24px] leading-none">{t.app.name}</span>
    </div>
  );
}

export default function WelcomePage() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [skipInstall, setSkipInstall] = useState(false);
  // null = noch unbekannt (beim Bauen auf dem Server)
  const needsInstall = useSyncExternalStore(noop, () => isMobile() && !isStandalone(), () => null);
  const slides = t.welcome.slides;
  const last = index === slides.length - 1;

  if (needsInstall === null) return <PublicPage>{null}</PublicPage>;

  if (needsInstall && !skipInstall) {
    return (
      <PublicPage>
        <Logo />
        <div className="flex flex-1 flex-col justify-center py-8">
          <InstallGuide beforeSignup />
        </div>
        <div className="space-y-1">
          <Button variant="ghost" className="w-full" onClick={() => setSkipInstall(true)}>
            {t.install.continueInBrowser}
          </Button>
          <ButtonLink href="/login" variant="ghost" className="w-full">
            {t.welcome.haveAccount}
          </ButtonLink>
        </div>
      </PublicPage>
    );
  }

  return (
    <PublicPage>
      <Logo />

      <div className="flex flex-1 flex-col justify-end gap-5 pb-12 pt-10">
        <p className="text-[13px] font-medium tabular-nums text-ink-faint">
          0{index + 1} / 0{slides.length}
        </p>
        <h1 className="font-display text-[56px] font-normal leading-[0.92] tracking-[-0.015em]">{slides[index].title}</h1>
        <p className="max-w-[30ch] text-[17px] leading-relaxed text-ink-soft">{slides[index].text}</p>
        <div className="mt-2 flex gap-1.5" aria-hidden="true">
          {slides.map((s, i) => (
            <span key={s.title} className={`h-[3px] rounded-full transition-all duration-300 ${i === index ? "w-8 bg-ink" : "w-4 bg-line"}`} />
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <Button size="lg" className="w-full" onClick={() => (last ? router.push("/signup") : setIndex(index + 1))}>
          {last ? t.welcome.getStarted : t.common.next}
        </Button>
        <ButtonLink href="/login" variant="ghost" className="w-full">
          {t.welcome.haveAccount}
        </ButtonLink>
      </div>
    </PublicPage>
  );
}
