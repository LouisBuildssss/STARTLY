import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Supabase-Verbindung für Server-Funktionen (API-Routen), die im Namen des
// angemeldeten Nutzers arbeiten. Der Login steckt in den Cookies des Browsers.
// Es gelten die normalen RLS-Regeln: Der Nutzer sieht nur seine eigenen Daten.
export async function createRouteClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        },
      },
    },
  );
}

/** Gibt den angemeldeten Nutzer zurück – oder null, wenn niemand angemeldet ist. */
export async function getRouteUser() {
  const supabase = await createRouteClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { supabase, user: null };
  return { supabase, user: data.user };
}
