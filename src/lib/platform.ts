// Erkennt, auf welchem Gerät die App läuft (nur im Browser benutzen).

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  // iPads melden sich manchmal als Mac – erkennbar am Touchscreen.
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

export function isAndroid(): boolean {
  return typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
}

export function isMobile(): boolean {
  return isIOS() || isAndroid();
}

/**
 * Läuft die Seite im eingebauten Browser einer anderen App (Instagram, TikTok, Snapchat …)?
 * Dort kann man Laurive nicht zum Home-Bildschirm hinzufügen.
 */
export function isInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return (
    /Instagram|FBAN|FBAV|FB_IAB|FBIOS|musical_ly|Bytedance|TikTok|Snapchat|LinkedInApp|Pinterest|Line\/|GSA\//i.test(ua) ||
    (isAndroid() && /; wv\)/.test(ua))
  );
}

/** Echtes Safari auf dem iPhone (nicht Chrome, Firefox, Edge oder ein App-Browser). */
export function isIOSSafari(): boolean {
  if (!isIOS() || isInAppBrowser()) return false;
  const ua = navigator.userAgent;
  return /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|DuckDuckGo/.test(ua);
}

/** Hauptversion von Safari (z. B. 26) oder null, wenn unbekannt. */
export function safariVersion(): number | null {
  if (typeof navigator === "undefined") return null;
  const match = navigator.userAgent.match(/Version\/(\d+)/);
  return match ? Number(match[1]) : null;
}

/** Läuft die App "installiert" (vom Home-Bildschirm) statt im normalen Browser? */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Zahl am App-Symbol setzen (wo der Browser das kann). */
export function setBadge(count: number) {
  if (typeof navigator === "undefined") return;
  const nav = navigator as Navigator & {
    setAppBadge?: (n?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0) nav.setAppBadge?.(count)?.catch(() => {});
    else nav.clearAppBadge?.()?.catch(() => {});
  } catch {}
}
