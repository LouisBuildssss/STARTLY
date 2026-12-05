import { aiEnabled } from "@/lib/features";
import { PlanScreen } from "./PlanScreen";

// Die Seite selbst läuft auf dem Server und gibt nur weiter, ob die KI eingeschaltet ist.
export default function PlanPage() {
  return <PlanScreen aiEnabled={aiEnabled()} />;
}
