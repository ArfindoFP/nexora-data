import ShinyText from "@/components/ShinyText";
import { Reveal } from "@/components/reveal";
import { Section } from "@/components/ui/section";
import type { LegalDocument } from "@/lib/legal";

export function LegalPage({ doc }: { doc: LegalDocument }) {
  return (
    <>
      <Section tone="paper" className="page-top">
        <div className="container-page max-w-[72ch] pb-10 md:pb-14">
          <Reveal>
            <h1 className="display-xl text-[clamp(2.2rem,5vw,3.6rem)] text-ink">
              <ShinyText>{doc.title}</ShinyText>
            </h1>
          </Reveal>
          <Reveal delay={60}>
            <p className="mt-4 max-w-[58ch] text-[17px] leading-relaxed text-ink-soft">
              {doc.intro}
            </p>
            <p className="mt-3 text-[13px] text-ink-soft">
              Terakhir diperbarui: {doc.updatedLabel}
            </p>
          </Reveal>
        </div>
      </Section>

      <Section tone="paper" className="border-t border-line">
        <div className="container-page section-pad max-w-[72ch]">
          <div className="space-y-12">
            {doc.sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-judul`}
                className="scroll-mt-[112px]"
              >
                <h2
                  id={`${section.id}-judul`}
                  className="font-display text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em] text-ink"
                >
                  {section.title}
                </h2>
                {section.paragraphs ? (
                  <div className="mt-3 space-y-3">
                    {section.paragraphs.map((paragraph) => (
                      <p
                        key={paragraph}
                        className="text-left text-[16px] leading-relaxed text-ink-soft md:text-justify"
                      >
                        {paragraph}
                      </p>
                    ))}
                  </div>
                ) : null}
                {section.items ? (
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-[16px] leading-relaxed text-ink-soft marker:text-electric">
                    {section.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}
          </div>
        </div>
      </Section>
    </>
  );
}
