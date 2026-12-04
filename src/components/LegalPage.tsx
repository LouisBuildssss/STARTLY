import type { ReactNode } from "react";
import { BackLink } from "@/components/BackLink";
import { t } from "@/messages/en";

// Rahmen für Datenschutz und Impressum (Platzhalter bis zur Veröffentlichung).
export function LegalPage({
  title,
  children,
  showPlaceholder = true,
  lang,
}: {
  title: string;
  children?: ReactNode;
  showPlaceholder?: boolean;
  lang?: string;
}) {
  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-6 pb-12 pt-[calc(2.25rem+env(safe-area-inset-top))]">
      <BackLink />
      <h1 lang={lang} className="hyphens-auto break-words font-display text-[44px] font-normal leading-[0.95]">
        {title}
      </h1>
      {showPlaceholder && (
        <p className="rounded-2xl bg-warn px-4 py-3 text-[14px] leading-relaxed text-warn-ink">{t.legal.placeholder}</p>
      )}
      {children}
    </main>
  );
}
