// Regeln für Benutzernamen – gilt im Browser UND auf dem Server.

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
export const MIN_PASSWORD_LENGTH = 8;

/** Großbuchstaben werden zu Kleinbuchstaben, Leerzeichen am Rand weg. */
export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username);
}

// Supabase braucht intern eine E-Mail-Adresse. Wir erzeugen eine unsichtbare
// Platzhalter-Adresse aus dem Benutzernamen. An sie wird nie etwas geschickt.
// Die Endung ".invalid" ist dafür reserviert, dass es sie garantiert nicht gibt.
// "startly" ist der alte Arbeitstitel. NICHT ändern: Alle bestehenden Konten
// hängen an dieser Adresse – nach einer Änderung könnte sich niemand mehr anmelden.
export const PSEUDO_EMAIL_DOMAIN = "users.startly.invalid";

export function usernameToEmail(username: string): string {
  return `${normalizeUsername(username)}@${PSEUDO_EMAIL_DOMAIN}`;
}
