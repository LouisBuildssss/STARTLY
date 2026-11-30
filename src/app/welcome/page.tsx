"use client";
// Willkommen: 3 kurze Bildschirme, was die App macht.
// Auf dem iPhone im Browser: zuerst die Installations-Anleitung,
// weil die installierte App einen eigenen Login braucht.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { InstallGuide } from "@/components/InstallGuide";
import { PublicPage } from "@/components/PublicPage";
import { Button, ButtonLink, Notice } from "@/components/ui";
import { isIOS, isStandalone } from "@/lib/platform";
import { t } from "@/messages/en";

export default function WelcomePage() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [showInstall, setShowInstall] = useState(false);
  const slides = t.welcome.slides;
  const last = index === slides.length - 1;

  function start() {
    if (isIOS() && !isStandalone()) setShowInstall(true);
    else router.push("/signup");
  }

  if (showInstall) {
    return (
      <PublicPage>
        <div className="flex flex-1 flex-col justify-center gap-6">
          <InstallGuide />
          <Notice>{t.install.iosFirstHint}</Notice>
        </div>
        <div className="space-y-3">
          <ButtonLink href="/signup" variant="secondary" className="w-full">
            {t.install.continueInBrowser}
          </ButtonLink>
        </div>
      </PublicPage>
    );
  }

  return (
    <PublicPage>
      <div className="flex items-center gap-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-8 w-8 rounded-[10px]" />
        <span className="font-display text-[24px] leading-none">{t.app.name}</span>
      </div>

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
        <Button size="lg" className="w-full" onClick={() => (last ? start() : setIndex(index + 1))}>
          {last ? t.welcome.getStarted : t.common.next}
        </Button>
        <ButtonLink href="/login" variant="ghost" className="w-full">
          {t.welcome.haveAccount}
        </ButtonLink>
      </div>
    </PublicPage>
  );
}
