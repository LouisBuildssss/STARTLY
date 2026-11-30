"use client";
// Zeigt die Wiederherstellungscodes an – mit Kopieren, Herunterladen und
// der Bestätigung "Ich habe sie gespeichert".

import { useState } from "react";
import { Button } from "@/components/ui";
import { t } from "@/messages/en";

export function RecoveryCodes({ codes, username, onConfirmed }: { codes: string[]; username: string; onConfirmed: () => void }) {
  const [copied, setCopied] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const text = `${t.codes.fileHeader}\n${t.auth.username}: ${username}\n\n${codes.join("\n")}\n`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = t.codes.fileName;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold">{t.codes.title}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">{t.codes.text}</p>
      </div>
      <ul className="grid grid-cols-2 gap-x-2 gap-y-2 rounded-2xl bg-zinc-100 px-2 py-4 font-mono text-[13px] sm:text-base dark:bg-zinc-800">
        {codes.map((code) => (
          <li key={code} className="select-all whitespace-nowrap text-center">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={copy}>
          {copied ? t.codes.copied : t.codes.copy}
        </Button>
        <Button variant="secondary" className="flex-1" onClick={download}>
          {t.codes.download}
        </Button>
      </div>
      <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">{t.codes.warning}</p>
      <label className="flex items-center gap-3 text-base font-medium">
        <input type="checkbox" className="h-5 w-5 accent-indigo-600" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        {t.codes.confirm}
      </label>
      <Button size="lg" className="w-full" disabled={!confirmed} onClick={onConfirmed}>
        {t.common.continue}
      </Button>
    </div>
  );
}
