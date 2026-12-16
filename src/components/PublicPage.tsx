"use client";
// Rahmen für Seiten ohne Anmeldung (Willkommen, Login, Registrieren).
// Wer schon angemeldet ist, wird direkt zu "Today" geschickt.

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

export function PublicPage({ children, redirectIfSignedIn = true }: { children: ReactNode; redirectIfSignedIn?: boolean }) {
  const router = useRouter();
  const [checked, setChecked] = useState(!redirectIfSignedIn);

  useEffect(() => {
    if (!redirectIfSignedIn) return;
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        if (data.session) router.replace("/today");
        else setChecked(true);
      });
    // Nur beim ersten Laden prüfen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!checked) return <Spinner />;
  return (
    <main className="page mx-auto flex w-full max-w-md flex-1 flex-col px-6 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(2.25rem+env(safe-area-inset-top))]">
      {children}
    </main>
  );
}
