"use client";
// Anleitung: Laurive zum Home-Bildschirm hinzufügen ("installieren").
// Erkennt, wo die Seite geöffnet ist, und zeigt genau die passenden Schritte:
// - iPhone + Safari (ab iOS 26 steckt "Teilen" hinter ⋯, vorher direkt in der Leiste)
// - iPhone + anderer Browser → in Safari öffnen
// - Browser in Instagram, TikTok, Snapchat … → im echten Browser öffnen
// - Android → Ein-Tipp-Knopf "Install Laurive" (wenn der Browser es anbietet), sonst Schritte
// - Computer → Link aufs Handy holen

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Button, Notice } from "@/components/ui";
import { promptInstall, useCanPromptInstall } from "@/lib/installPrompt";
import { isAndroid, isIOS, isIOSSafari, isInAppBrowser, safariVersion } from "@/lib/platform";
import { t } from "@/messages/en";

export type InstallVariant = "ios-safari" | "ios-safari-old" | "ios-other" | "inapp" | "android" | "desktop";

const VARIANTS: InstallVariant[] = ["ios-safari", "ios-safari-old", "ios-other", "inapp", "android", "desktop"];

function detectVariant(): InstallVariant {
  // Nur beim Entwickeln: ?installVariant=ios-safari zeigt eine bestimmte Anleitung zum Testen.
  if (process.env.NODE_ENV !== "production") {
    const forced = new URLSearchParams(window.location.search).get("installVariant") as InstallVariant | null;
    if (forced && VARIANTS.includes(forced)) return forced;
  }
  if (isInAppBrowser()) return "inapp";
  if (isIOS()) {
    if (!isIOSSafari()) return "ios-other";
    const version = safariVersion();
    return version !== null && version < 26 ? "ios-safari-old" : "ios-safari";
  }
  if (isAndroid()) return "android";
  return "desktop";
}

const noop = () => () => {};

/** Welche Anleitung passt? (null, solange die Seite noch auf dem Server gebaut wird) */
export function useInstallVariant(): InstallVariant | null {
  return useSyncExternalStore(noop, detectVariant, () => null);
}

/** beforeSignup: auf der Willkommensseite – dann der Tipp "erst installieren, dann Konto anlegen". */
export function InstallGuide({ beforeSignup = false }: { beforeSignup?: boolean }) {
  const variant = useInstallVariant();
  if (!variant) return null;

  switch (variant) {
    case "ios-safari":
    case "ios-safari-old":
      return (
        <Guide title={t.install.iosTitle} text={`${t.install.why} ${t.install.iosWhy}`}>
          <Steps
            steps={variant === "ios-safari" ? t.install.iosStepsNew : t.install.iosStepsOld}
            icons={variant === "ios-safari" ? [<DotsIcon key="d" />, <ShareIcon key="s" />, <AddIcon key="a" />, null] : [<ShareIcon key="s" />, <AddIcon key="a" />, null]}
          />
          <p className="text-[13px] leading-relaxed text-ink-faint">{t.install.iosHelp}</p>
          {beforeSignup && <Notice>{t.install.iosFirstHint}</Notice>}
        </Guide>
      );
    case "ios-other":
      return (
        <Guide title={t.install.otherBrowserTitle} text={t.install.otherBrowserText}>
          <Steps steps={t.install.otherBrowserSteps} icons={[null, null, null]} />
          <CopyLink />
        </Guide>
      );
    case "inapp":
      return (
        <Guide title={t.install.inAppTitle} text={t.install.inAppText}>
          <Steps steps={t.install.inAppSteps} icons={[<DotsIcon key="d" />, null]} />
          <CopyLink />
        </Guide>
      );
    case "android":
      return <AndroidGuide />;
    case "desktop":
      return (
        <Guide title={t.install.desktopTitle} text={t.install.desktopText}>
          <CopyLink />
        </Guide>
      );
  }
}

function AndroidGuide() {
  const canPrompt = useCanPromptInstall();
  const [installed, setInstalled] = useState(false);

  async function install() {
    const outcome = await promptInstall();
    if (outcome === "accepted") setInstalled(true);
  }

  return (
    <Guide title={t.install.androidTitle} text={`${t.install.why} ${t.install.androidWhy}`}>
      {installed ? (
        <Notice>{t.install.androidInstalled}</Notice>
      ) : canPrompt ? (
        <Button size="lg" className="w-full" onClick={install}>
          {t.install.androidInstallButton}
        </Button>
      ) : (
        <>
          <Steps steps={t.install.androidSteps} icons={[<MenuIcon key="m" />, null, null]} />
          <p className="text-[13px] leading-relaxed text-ink-faint">{t.install.androidOtherBrowser}</p>
        </>
      )}
    </Guide>
  );
}

function Guide({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h2 className="font-display text-[34px] leading-[1.02]">{title}</h2>
        <p className="text-[15px] leading-relaxed text-ink-soft">{text}</p>
      </div>
      {children}
    </div>
  );
}

function Steps({ steps, icons }: { steps: readonly string[]; icons: (ReactNode | null)[] }) {
  return (
    <ol className="space-y-3">
      {steps.map((step, i) => (
        <li key={step} className="flex items-center gap-4 rounded-2xl border border-line bg-card px-4 py-3.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-medium text-on-primary">
            {i + 1}
          </span>
          <span className="flex-1 text-[15px] leading-snug">{step}</span>
          {icons[i] && (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-ink" aria-hidden="true">
              {icons[i]}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Kopiert Text – erst auf dem modernen Weg, sonst auf dem alten (klappt in vielen App-Browsern). */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** Link gut lesbar (zum Abtippen oder Gedrückthalten) plus Knopf zum Kopieren. */
function CopyLink() {
  const [copied, setCopied] = useState(false);
  const url = typeof window === "undefined" ? "" : window.location.origin;

  async function copy() {
    if (await copyText(url)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  }

  return (
    <div className="space-y-2">
      <p className="select-all rounded-2xl border border-line bg-card px-4 py-3 text-center text-[17px] font-medium tracking-tight">
        {url.replace(/^https?:\/\//, "")}
      </p>
      <Button variant="secondary" className="w-full" onClick={copy}>
        {copied ? t.install.copied : t.install.copyLink}
      </Button>
    </div>
  );
}

const iconProps = {
  viewBox: "0 0 24 24",
  className: "h-[22px] w-[22px]",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

/** ⋯ (Mehr-Knopf in Safari ab iOS 26 und in vielen Apps) */
function DotsIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="8" cy="12" r="0.6" fill="currentColor" />
      <circle cx="12" cy="12" r="0.6" fill="currentColor" />
      <circle cx="16" cy="12" r="0.6" fill="currentColor" />
    </svg>
  );
}

/** Teilen-Symbol (Quadrat mit Pfeil nach oben) */
function ShareIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
    </svg>
  );
}

/** "Zum Home-Bildschirm" (Quadrat mit Plus) */
function AddIcon() {
  return (
    <svg {...iconProps}>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8.5v7M8.5 12h7" />
    </svg>
  );
}

/** ⋮ (Menü in Chrome auf Android) */
function MenuIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="6" r="0.9" fill="currentColor" />
      <circle cx="12" cy="12" r="0.9" fill="currentColor" />
      <circle cx="12" cy="18" r="0.9" fill="currentColor" />
    </svg>
  );
}
