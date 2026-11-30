"use client";
// Schritt-für-Schritt-Anleitung: App zum Home-Bildschirm hinzufügen.
// Erkennt iPhone / Android / Computer und zeigt die passende Anleitung.

import { useEffect, useState } from "react";
import { isAndroid, isIOS } from "@/lib/platform";
import { t } from "@/messages/en";

type Platform = "ios" | "android" | "desktop";

export function useInstallPlatform(): Platform | null {
  const [platform, setPlatform] = useState<Platform | null>(null);
  useEffect(() => {
    // Erst nach dem Laden im Browser bekannt.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlatform(isIOS() ? "ios" : isAndroid() ? "android" : "desktop");
  }, []);
  return platform;
}

export function InstallGuide() {
  const platform = useInstallPlatform();
  if (!platform) return null;

  if (platform === "desktop") {
    return (
      <div className="space-y-3">
        <h2 className="font-display text-[32px] leading-none">{t.install.desktopTitle}</h2>
        <p className="text-[15px] leading-relaxed text-ink-soft">{t.install.desktopText}</p>
      </div>
    );
  }

  const ios = platform === "ios";
  const steps = ios ? t.install.iosSteps : t.install.androidSteps;
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h2 className="font-display text-[32px] leading-none">{ios ? t.install.iosTitle : t.install.androidTitle}</h2>
        <p className="text-[15px] leading-relaxed text-ink-soft">{ios ? t.install.iosWhy : t.install.androidWhy}</p>
      </div>
      <ol className="space-y-4">
        {steps.map((step, i) => (
          <li key={step} className="flex gap-4">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-ink text-[13px] font-medium">
              {i + 1}
            </span>
            <span className="pt-0.5 text-[15px] leading-relaxed">
              {step}
              {ios && i === 0 ? <ShareIcon /> : null}
            </span>
          </li>
        ))}
      </ol>
      {ios ? <p className="text-[13px] text-ink-faint">{t.install.iosNotSafari}</p> : null}
    </div>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="ml-1.5 inline h-5 w-5 align-text-bottom" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
    </svg>
  );
}
