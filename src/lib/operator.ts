import "server-only";

// Wer die App betreibt (für Impressum und später die Datenschutzerklärung).
// Die echten Angaben stehen NICHT im Code, sondern in Umgebungsvariablen:
// lokal in .env.local, online bei Vercel. Eingetragen werden sie mit
// scripts/imprint-form.ps1 – so landen Name und Adresse nie auf GitHub.
// Fehlen Name oder E-Mail, zeigt die Seite weiter den Platzhalter-Hinweis.
// Die Anschrift ist freiwillig: Louis hat am 03.12.2026 entschieden, sie vorerst
// auf eigenes Risiko wegzulassen (rechtlich ist sie Pflicht, sobald die App öffentlich ist).

export type Operator = {
  name: string;
  street?: string;
  city?: string;
  country: string;
  email: string;
  phone?: string;
};

function read(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function getOperator(): Operator | null {
  const name = read("IMPRINT_NAME");
  const street = read("IMPRINT_STREET");
  const city = read("IMPRINT_CITY");
  const email = read("IMPRINT_EMAIL");
  if (!name || !email) return null;
  return {
    name,
    street,
    city,
    country: read("IMPRINT_COUNTRY") ?? "Deutschland",
    email,
    phone: read("IMPRINT_PHONE"),
  };
}
