import type { Metadata } from "next";
import ShinyText from "@/components/ShinyText";
import Image from "next/image";
import Link from "next/link";
import { ExtraServices } from "@/components/layanan/extra-services";
import { Reveal } from "@/components/reveal";
import { Section } from "@/components/ui/section";
import { BrandWhatsAppIcon } from "@/components/ui/whatsapp-icon";
import StarBorder from "@/components/StarBorder";
import { deviceOrder, type DeviceKey } from "@/lib/content";
import { getPublicRates } from "@/lib/rates-data";
import { site, waLink } from "@/lib/site";
import { getSiteContent } from "@/lib/site-content-data";

export const metadata: Metadata = {
  title: "Layanan Servis HP, Laptop, PC & Printer",
  description:
    "Rincian layanan servis HP, laptop, PC, dan printer di Nexora Data Pulo Gebang: layar, baterai, motherboard, upgrade RAM/SSD, rakit PC, servis printer, dan pemulihan data.",
  alternates: { canonical: "/layanan" },
  openGraph: {
    title: "Layanan Servis HP, Laptop, PC & Printer · Nexora Data",
    description:
      "Layar, baterai, motherboard, upgrade RAM/SSD, rakit PC, servis printer, dan pemulihan data di Jakarta Timur.",
    url: "/layanan",
  },
};

export default async function LayananPage() {
  const [content, rates] = await Promise.all([getSiteContent(), getPublicRates()]);
  const serviceBlocks = content.services
    .filter((item) => item.kind === "detail")
    .sort(
      (a, b) =>
        deviceOrder.indexOf(a.slug as DeviceKey) -
        deviceOrder.indexOf(b.slug as DeviceKey),
    );
  const extraServices = content.services.filter(
    (item) => item.kind === "tambahan",
  );

  return (
    <>
      <Section tone="paper" className="page-top">
        <div className="container-page pb-8 md:pb-12">
          <Reveal>
            <h1 className="display-xl text-[clamp(2.2rem,5vw,3.6rem)] text-ink"><ShinyText>Layanan</ShinyText><span className="sr-only"> servis HP, laptop, PC &amp; printer di Jakarta Timur</span></h1>
          </Reveal>
          <Reveal delay={60}>
            <p className="mt-4 max-w-[58ch] text-[17px] leading-relaxed text-ink-soft">
              Servis HP, laptop, PC, dan printer di Pulo Gebang, Cakung,
              Jakarta Timur. Diagnosa gratis, harga disepakati lebih dulu.
            </p>
          </Reveal>

          <Reveal delay={100}>
            <nav aria-label="Layanan per perangkat" className="mt-6 flex flex-wrap gap-2">
              {serviceBlocks.map((block) => {
                const device = block.slug as DeviceKey;
                return (
                  <a
                    key={device}
                    href={`#${device}`}
                    className="rounded-full border border-line bg-card px-4 py-2 text-[14px] font-medium text-ink transition-colors hover:border-ink/30"
                  >
                    {rates.estimates[device].label}
                  </a>
                );
              })}
            </nav>
          </Reveal>
        </div>
      </Section>

      {serviceBlocks.map((block, index) => {
        const device = block.slug as DeviceKey;
        const data = rates.estimates[device];
        const imageFirst = index % 2 === 0;

        return (
          <Section
            key={device}
            id={device}
            tone="paper"
            className={
              index > 0
                ? "scroll-mt-24 border-t border-line"
                : "scroll-mt-24"
            }
          >
            <div className="container-page section-pad">
              <div className="grid items-start gap-y-8 md:grid-cols-12 md:gap-x-12">
                <Reveal
                  className={
                    imageFirst
                      ? "md:col-span-5"
                      : "md:col-span-5 md:order-2"
                  }
                >
                  <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-paper-deep">
                    <Image
                      src={block.imageUrl}
                      alt={block.imageAlt}
                      fill
                      sizes="(min-width: 768px) 40vw, 100vw"
                      className="object-cover"
                    />
                  </div>
                </Reveal>

                <div
                  className={
                    imageFirst
                      ? "md:col-span-7"
                      : "md:col-span-7 md:order-1"
                  }
                >
                  <Reveal>
                    <h2 className="display-lg text-[clamp(1.8rem,3.4vw,2.8rem)] text-ink"><ShinyText>{block.title}</ShinyText></h2>
                    <p className="mt-3 max-w-[52ch] text-[16px] leading-relaxed text-ink-soft md:text-[17px]">
                      {block.description}
                    </p>
                  </Reveal>

                  <Reveal delay={60}>
                    <ul className="mt-6 border-t border-line">
                      {data.items.map((item) => (
                        <li
                          key={item.issue}
                          className="flex items-baseline justify-between gap-6 border-b border-line py-3 text-[15px] md:text-[16px]"
                        >
                          <span className="text-ink-soft">{item.issue}</span>
                          <span className="shrink-0 tabular-nums text-ink">
                            {item.price}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <p className="mt-4 max-w-[58ch] text-[14px] leading-relaxed text-ink-soft">
                      {data.note}
                    </p>

                    <div className="mt-6 flex flex-wrap items-center gap-4">
                      <StarBorder
                        as="a"
                        href={waLink(
                          `Halo Nexora Data, saya mau servis ${data.full.toLowerCase()}. Bisa dibantu cek estimasinya?`,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        backgroundColor="#25D366"
                        textColor="#090B10"
                        borderColor="rgba(9,11,16,0.18)"
                        radius={999}
                        className="text-[14px] font-semibold"
                      >
                        <BrandWhatsAppIcon className="h-4 w-4" />
                        Tanya soal {data.label}
                      </StarBorder>
                      <Link
                        href="/tarif"
                        className="text-[14px] font-semibold text-ink underline underline-offset-4 hover:text-electric"
                      >
                        Lihat estimasi biaya
                      </Link>
                    </div>
                  </Reveal>
                </div>
              </div>
            </div>
          </Section>
        );
      })}

      <ExtraServices services={extraServices} />

      <Section tone="navy">
        <div className="container-page section-pad">
          <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <h2 className="display-lg text-[clamp(1.7rem,3vw,2.4rem)] text-white"><ShinyText>Belum yakin rusaknya?</ShinyText></h2>
              <p className="mt-3 max-w-[52ch] text-[16px] leading-relaxed text-dim">
                Bawa perangkat anda ke {site.address.full}. Diagnosa gratis, dan
                kamu tetap boleh pulang tanpa perbaikan.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <StarBorder
                as="a"
                href={waLink(
                  "Halo Nexora Data, saya belum tahu kerusakan perangkat saya. Bisa dibantu diagnosa?",
                )}
                target="_blank"
                rel="noopener noreferrer"
                backgroundColor="#25D366"
                textColor="#090B10"
                borderColor="rgba(9,11,16,0.18)"
                radius={999}
                className="text-[15px] font-semibold"
              >
                <BrandWhatsAppIcon className="h-5 w-5" />
                Chat WhatsApp
              </StarBorder>
              <a
                href={`tel:+${site.phone.intl}`}
                className="text-[15px] font-semibold text-white underline underline-offset-4"
              >
                {site.phone.display}
              </a>
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}
