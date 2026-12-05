import { aiEnabled } from "@/lib/features";
import { GoalsScreen } from "./GoalsScreen";

// Läuft auf dem Server und gibt nur weiter, ob die KI (für "Get goal ideas") eingeschaltet ist.
export default function GoalsPage() {
  return <GoalsScreen aiEnabled={aiEnabled()} />;
}
