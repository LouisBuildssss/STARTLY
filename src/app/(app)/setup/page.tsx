import { aiEnabled } from "@/lib/features";
import { SetupScreen } from "./SetupScreen";

// Läuft auf dem Server und gibt nur weiter, ob die KI (für Zielvorschläge) eingeschaltet ist.
export default function SetupPage() {
  return <SetupScreen aiEnabled={aiEnabled()} />;
}
