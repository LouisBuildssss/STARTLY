import "server-only";

// Schalter für Funktionen, die von Einstellungen auf dem Server abhängen.
// Die KI ist nur an, wenn ein Anthropic-Schlüssel hinterlegt ist. Solange sie aus ist,
// blenden die Seiten alle KI-Knöpfe aus, statt eine Fehlermeldung zu zeigen.
// (Wird beim Bauen der App gelesen – nach dem Eintragen des Schlüssels neu veröffentlichen.)
export function aiEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}
