import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { getOperator } from "@/lib/operator";
import { privacy } from "@/messages/privacy";

const linkClass = "underline decoration-line underline-offset-4 hover:decoration-ink";

// Die komplette Datenschutzerklärung. Text aus src/messages/privacy.ts,
// Name und Kontakt der verantwortlichen Person aus den Impressum-Angaben.
export function PrivacyPolicy({ lang }: { lang: "en" | "de" }) {
  const tx = privacy[lang];
  const op = getOperator();

  return (
    <LegalPage title={tx.heading} showPlaceholder={false} lang={lang}>
      <div lang={lang} className="space-y-8 text-[15px] leading-relaxed text-ink-soft">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px] text-ink-faint">
          <span>{tx.lastUpdated}</span>
          <Link href={lang === "en" ? "/privacy/de" : "/privacy"} className={`text-ink-soft ${linkClass}`}>
            {tx.otherLanguage}
          </Link>
        </div>

        <section className="space-y-3">
          <h2 className="text-[17px] font-semibold text-ink">{tx.controllerHeading}</h2>
          {op ? (
            <>
              <p>{tx.controllerIntro}</p>
              <address className="not-italic text-ink">
                {[op.name, op.street, op.city, op.country].filter(Boolean).map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </address>
              <p>
                {tx.email}:{" "}
                <a href={`mailto:${op.email}`} className={`text-ink ${linkClass}`}>
                  {op.email}
                </a>
              </p>
            </>
          ) : (
            <p>{tx.controllerMissing}</p>
          )}
        </section>

        {tx.sections.map((section) => (
          <section key={section.heading} className="space-y-3">
            <h2 className="text-[17px] font-semibold text-ink">{section.heading}</h2>
            {section.parts.map((part, i) => (
              <div key={i} className="space-y-2">
                {part.title && <h3 className="font-medium text-ink">{part.title}</h3>}
                {part.text?.map((p) => (
                  <p key={p}>{p}</p>
                ))}
                {part.list && (
                  <ul className="list-disc space-y-1.5 pl-5 marker:text-ink-faint">
                    {part.list.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </section>
        ))}
      </div>
    </LegalPage>
  );
}
