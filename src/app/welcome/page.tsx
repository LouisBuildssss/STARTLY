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
import { Words, m } from "@/components/motion";
import { Button, ButtonLink } from "@/components/ui";
import { isMobile, isStandalone } from "@/lib/platform";
import { t } from "@/messages/en";

const noop = () => () => {};

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center bg-primary text-on-primary">
        <LaurelWreath className="h-8 w-8 text-leaf-flip" strokeScale={1.3} />
      </span>
      <span className="font-display text-[27px] leading-none">{t.app.name}</span>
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

      {/* Großer Kranz, der rechts aus dem Bild läuft. Er wächst und dreht sich mit jeder Seite weiter. Auf dem Handy
          so groß wie der Platz über der Überschrift (488px = alles darunter), auf breiten Bildschirmen neben dem Text. */}
      <div data-own-motion="" aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-canvas">
        <m.div
          className="absolute left-1/2 top-[calc(2rem+env(safe-area-inset-top))] -ml-14 aspect-square h-[clamp(150px,calc(100dvh-488px),360px)] sm:ml-60 sm:h-[min(45dvh,360px)]"
          initial={false}
          animate={{ rotate: index * 51 }}
          transition={{ type: "spring", stiffness: 70, damping: 15 }}
        >
          <LaurelWreath moving="grow" className="h-full w-full text-leaf" strokeScale={0.45} />
        </m.div>
      </div>

      {/* key: jede Seite steigt neu hoch */}
      <div key={index} data-own-motion="" className="flex flex-1 flex-col justify-end gap-5 pb-10 pt-10">
        <h1 className="font-display text-[68px] font-normal leading-[0.88] tracking-[-0.025em] text-balance">
          <Words text={slides[index].title} />
        </h1>
        <p className="slide-x max-w-[30ch] text-[17px] leading-relaxed text-ink-soft">{slides[index].text}</p>
      </div>

      <div className="mb-6 flex gap-2" aria-label={`${index + 1} / ${slides.length}`} role="img">
        {slides.map((s, i) => (
          <span key={s.title} className="h-[3px] flex-1 bg-line-soft">
            <span className={`block h-full origin-left bg-leaf transition-transform duration-700 ease-ink ${i <= index ? "scale-x-100" : "scale-x-0"}`} />
          </span>
        ))}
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
