"use client";
// "use client" heißt: Dieser Teil läuft im Browser (auf dem Handy),
// nicht auf dem Server. Nötig, weil er nach dem Laden selbst etwas prüft.

import { useEffect, useState } from "react";
import { t } from "@/messages/en";

type Status = "notConfigured" | "checking" | "connected" | "unreachable";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Kleine Testanzeige für Phase 0: Kann die App Supabase erreichen?
export function SystemCheck() {
  const [status, setStatus] = useState<Status>(
    url && key ? "checking" : "notConfigured",
  );

  useEffect(() => {
    if (!url || !key) return;
    // Fragt bei Supabase nach: "Bist du da?" (Gesundheits-Check)
    fetch(`${url}/auth/v1/health`, { headers: { apikey: key } })
      .then((res) => setStatus(res.ok ? "connected" : "unreachable"))
      .catch(() => setStatus("unreachable"));
  }, []);

  const color = {
    notConfigured: "bg-zinc-400",
    checking: "bg-amber-400",
    connected: "bg-emerald-500",
    unreachable: "bg-red-500",
  }[status];

  return (
    <section className="w-full rounded-2xl border border-black/10 p-4 dark:border-white/15">
      <h2 className="text-sm font-medium text-zinc-500">{t.systemCheck.title}</h2>
      <p className="mt-2 flex items-center gap-2">
        <span className={`inline-block h-2.5 w-2.5 rounded-full ${color}`} />
        <span>
          {t.systemCheck.database}: {t.systemCheck[status]}
        </span>
      </p>
    </section>
  );
}
