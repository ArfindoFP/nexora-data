import Image from "next/image";
import ShinyText from "@/components/ShinyText";
import Link from "next/link";

import { Reveal } from "@/components/reveal";
import { Section } from "@/components/ui/section";
import { serviceIcon, type ServiceOffering } from "@/lib/site-content";

export function ExtraServices({ services }: { services: ServiceOffering[] }) {
  if (services.length === 0) return null;

  return (
    <Section
      id="layanan-tambahan"
      tone="paper"
      className="scroll-mt-24 border-t border-line"
    >
      <div className="container-page section-pad">
        <Reveal>
          <h2 className="display-lg text-[clamp(1.8rem,3.2vw,2.6rem)] text-ink"><ShinyText>Layanan tambahan</ShinyText></h2>
        </Reveal>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service, index) => {
            const Icon = serviceIcon(service.slug);

            return (
              <Reveal key={service.id} delay={index * 50} className="h-full">
                <Link
                  id={service.slug}
                  href={service.href}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card transition-colors hover:border-ink/25 scroll-mt-24"
                >
                  {service.imageUrl ? (
                    <span className="relative block aspect-[4/3] w-full shrink-0 overflow-hidden bg-paper-deep">
                      <Image
                        src={service.imageUrl}
                        alt={service.imageAlt || service.title}
                        fill
                        sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                        className="object-cover transition-transform duration-300 ease-out-expo group-hover:scale-[1.02]"
                      />
                    </span>
                  ) : (
                    <span className="flex aspect-[4/3] w-full shrink-0 items-center justify-center bg-paper-deep">
                      <Icon
                        aria-hidden="true"
                        strokeWidth={1.7}
                        className="h-10 w-10 text-electric"
                      />
                    </span>
                  )}

                  <span className="flex flex-1 flex-col px-5 py-5">
                    <span className="font-display text-[17px] font-semibold leading-snug text-ink">
                      {service.title}
                    </span>
                    {service.description ? (
                      <span className="mt-2 text-[14px] leading-relaxed text-ink-soft">
                        {service.description}
                      </span>
                    ) : null}
                  </span>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </div>
    </Section>
  );
}
