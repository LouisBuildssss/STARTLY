import { LegalPage } from "@/components/LegalPage";
import { getOperator } from "@/lib/operator";
import { t } from "@/messages/en";

export const metadata = { title: `${t.legal.imprintTitle} – ${t.app.name}` };

export default function ImprintPage() {
  const op = getOperator();
  const tx = t.legal.imprint;

  return (
    <LegalPage title={t.legal.imprintTitle} showPlaceholder={!op}>
      {op && (
        <section data-imprint className="space-y-6 text-[15px] leading-relaxed">
          <div className="space-y-2">
            <p className="text-[13px] text-ink-faint">{tx.lawNote}</p>
            <address className="not-italic text-ink">
              {[op.name, op.street, op.city, op.country]
                .filter(Boolean)
                .map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
            </address>
          </div>

          <div className="space-y-1">
            <p className="text-[13px] text-ink-faint">{tx.contact}</p>
            <p className="text-ink">
              {tx.email}:{" "}
              <a href={`mailto:${op.email}`} className="underline decoration-line underline-offset-4 hover:decoration-ink">
                {op.email}
              </a>
            </p>
            {op.phone && (
              <p className="text-ink">
                {tx.phone}:{" "}
                <a href={`tel:${op.phone.replace(/[^\d+]/g, "")}`} className="underline decoration-line underline-offset-4 hover:decoration-ink">
                  {op.phone}
                </a>
              </p>
            )}
          </div>

          <p className="text-ink-soft">{tx.note}</p>
        </section>
      )}
    </LegalPage>
  );
}
