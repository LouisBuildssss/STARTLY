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
      <div className="flex items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-10 w-10 rounded-xl" />
        <span className="text-xl font-bold">{t.app.name}</span>
      </div>

      <div className="flex flex-1 flex-col justify-center gap-4 py-10">
        <h1 className="text-4xl font-bold leading-tight tracking-tight">{slides[index].title}</h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400">{slides[index].text}</p>
        <div className="mt-4 flex gap-2" aria-hidden="true">
          {slides.map((s, i) => (
            <span key={s.title} className={`h-2 rounded-full transition-all ${i === index ? "w-6 bg-indigo-600" : "w-2 bg-zinc-300 dark:bg-zinc-700"}`} />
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
