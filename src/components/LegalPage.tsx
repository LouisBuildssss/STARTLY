import Link from "next/link";
import type { ReactNode } from "react";
import { t } from "@/messages/en";

// Rahmen für Datenschutz und Impressum (Platzhalter bis zur Veröffentlichung).
export function LegalPage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-6 pb-10 pt-[calc(2rem+env(safe-area-inset-top))]">
      <Link href="/settings" className="text-sm text-indigo-600 dark:text-indigo-400">
        ‹ {t.common.back}
      </Link>
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
        {t.legal.placeholder}
      </p>
      {children}
    </main>
  );
}
