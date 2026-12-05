import Image from "next/image";
import { Reveal } from "@/components/reveal";
import ShinyText from "@/components/ShinyText";
import SplitText from "@/components/SplitText";
import { HeroImageReveal } from "@/components/home/hero-image-reveal";
import { HeroTrustBadges } from "@/components/home/hero-trust-badges";
import { OpenStatus } from "@/components/home/open-status";
import { Section } from "@/components/ui/section";
import ArrowFillButton from "@/components/ui/arrow-fill-button";
import StarBorder from "@/components/StarBorder";
import { BrandWhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { waDefault } from "@/lib/site";
import type { SiteHero } from "@/lib/site-content";

export async function Hero({ hero }: { hero: SiteHero }) {
  return (
    <Section tone="paper" className="overflow-hidden">
      <div className="container-page grid items-center gap-10 pb-14 pt-[104px] md:pb-20 lg:pt-[140px] lg:grid-cols-[1fr_0.95fr] lg:gap-14">
        <Reveal>
          <SplitText
            tag="p"
            text={hero.eyebrow}
            className="text-[13px] font-semibold text-electric"
            trigger="load"
            delay={25}
            duration={0.6} // ponytail: 600 ms sengaja di luar aturan 200-400 ms (preferensi user)
          />

          <h1 className="mt-4 font-display text-[clamp(2.4rem,5vw,4rem)] font-bold leading-[1.04] tracking-[-0.03em] text-ink">
            <ShinyText>{hero.title}</ShinyText>
            <span className="sr-only"> di Jakarta Timur</span>
          </h1>

          <p className="mt-5 max-w-[52ch] text-[17px] leading-relaxed text-ink-soft md:text-[18px]">
            {hero.subtitle}
          </p>

          <HeroTrustBadges badges={hero.badges} />

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <StarBorder
              as="a"
              href={waDefault}
              target="_blank"
              rel="noopener noreferrer"
              backgroundColor="#25D366"
              textColor="#090B10"
              borderColor="rgba(9,11,16,0.18)"
              radius={999}
              className="text-[15px] font-semibold"
            >
              <BrandWhatsAppIcon className="h-5 w-5" />
              Konsultasi WhatsApp
            </StarBorder>

            <ArrowFillButton
              href="/cek-status"
              btnText="Cek status servis"
              tone="on-light"
            />
          </div>

          <OpenStatus tone="light" className="mt-6" />
        </Reveal>

        <HeroImageReveal className="relative aspect-[4/3] overflow-hidden rounded-[20px] border border-ink/10 bg-paper-deep shadow-[0_24px_60px_-24px_rgba(9,11,16,0.35)] ring-1 ring-ink/5">
          <Image
            src={hero.imageUrl}
            alt={hero.imageAlt}
            fill
            priority
            sizes="(min-width: 1024px) 46vw, 100vw"
            className="object-cover"
          />
        </HeroImageReveal>
      </div>
    </Section>
  );
}