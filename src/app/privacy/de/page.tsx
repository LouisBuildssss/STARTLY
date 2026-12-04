import { PrivacyPolicy } from "@/components/PrivacyPolicy";
import { t } from "@/messages/en";
import { privacy } from "@/messages/privacy";

export const metadata = { title: `${privacy.de.title} – ${t.app.name}` };

export default function PrivacyPageGerman() {
  return <PrivacyPolicy lang="de" />;
}
