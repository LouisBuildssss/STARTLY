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
      <h1 lang={lang} className="hyphens-auto break-words font-display text-[36px] font-normal leading-[0.95]">
        {title}
      </h1>
      {showPlaceholder && (
        <p className="border-l-[3px] border-ink py-0.5 pl-4 text-[15px] leading-relaxed">{t.legal.placeholder}</p>
      )}
      {children}
    </main>
  );
}
