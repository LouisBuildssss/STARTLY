"use client";
// Zeigt die Wiederherstellungscodes an – mit Kopieren, Herunterladen und
// der Bestätigung "Ich habe sie gespeichert".

import { useState } from "react";
import { Button, Display } from "@/components/ui";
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
    <div className="space-y-6">
      <div className="space-y-3">
        <Display className="text-[38px]">{t.codes.title}</Display>
        <p className="text-[15px] leading-relaxed text-ink-soft">{t.codes.text}</p>
      </div>
      <ul className="grid grid-cols-2 gap-x-2 gap-y-3 rounded-3xl border border-line bg-card px-3 py-5 font-mono text-[13px] tracking-wide sm:text-[15px]">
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
      <p className="rounded-2xl bg-warn px-4 py-3 text-[14px] leading-relaxed text-warn-ink">{t.codes.warning}</p>
      <label className="flex items-center gap-3 text-[15px] font-medium">
        <input type="checkbox" className="h-5 w-5" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        {t.codes.confirm}
      </label>
      <Button size="lg" className="w-full" disabled={!confirmed} onClick={onConfirmed}>
        {t.common.continue}
      </Button>
    </div>
  );
}
