"use client";
// Startseite: leitet weiter – angemeldet → Today, sonst → Willkommen.

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => router.replace(data.session ? "/today" : "/welcome"));
  }, [router]);
  return <Spinner />;
}
