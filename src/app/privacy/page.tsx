import { PrivacyPolicy } from "@/components/PrivacyPolicy";
import { t } from "@/messages/en";
import { privacy } from "@/messages/privacy";

export const metadata = { title: `${privacy.en.title} – ${t.app.name}` };

export default function PrivacyPage() {
  return <PrivacyPolicy lang="en" />;
}
