"use client";
// "Zurück"-Link, der zur vorherigen Seite geht (z. B. von Datenschutz zurück zu Registrieren oder Settings).

import { useRouter } from "next/navigation";
import { t } from "@/messages/en";

export function BackLink() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
      className="text-[14px] text-ink-soft hover:text-ink"
    >
      ← {t.common.back}
    </button>
  );
}
