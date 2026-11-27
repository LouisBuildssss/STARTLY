import { createBrowserClient } from "@supabase/ssr";

// Erstellt die Verbindung zu Supabase (unserer Datenbank) für den Browser.
// Die beiden Werte kommen aus der Datei .env.local (lokal) bzw. aus den
// Einstellungen bei Vercel (online). Sie stehen absichtlich NICHT im Code.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
