import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";

// Alle Seiten in diesem Ordner "(app)" brauchen eine Anmeldung.
// Die Klammern im Ordnernamen bedeuten: Der Name taucht nicht in der Adresse auf.
export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
