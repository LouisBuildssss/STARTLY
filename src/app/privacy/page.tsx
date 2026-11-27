import { LegalPage } from "@/components/LegalPage";
import { t } from "@/messages/en";

export const metadata = { title: `${t.legal.privacyTitle} – ${t.app.name}` };

export default function PrivacyPage() {
  return (
    <LegalPage title={t.legal.privacyTitle}>
      <ul className="list-disc space-y-2 pl-5 text-zinc-700 dark:text-zinc-300">
        {t.legal.privacySummary.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </LegalPage>
  );
}
