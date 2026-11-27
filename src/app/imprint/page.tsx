import { LegalPage } from "@/components/LegalPage";
import { t } from "@/messages/en";

export const metadata = { title: `${t.legal.imprintTitle} – ${t.app.name}` };

export default function ImprintPage() {
  return <LegalPage title={t.legal.imprintTitle} />;
}
