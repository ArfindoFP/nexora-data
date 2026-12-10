import type { Metadata } from "next";
import ShinyText from "@/components/ShinyText";
import Link from "next/link";
import { Estimate } from "@/components/estimate";
import { Reveal } from "@/components/reveal";
import { PriceTable } from "@/components/tarif/pricing";
import { Section } from "@/components/ui/section";
import StarBorder from "@/components/StarBorder";
import { BrandWhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { site, waDefault } from "@/lib/site";
import { getPublicRates } from "@/lib/rates-data";

export const metadata: Metadata = {
  title: "Estimasi Biaya Servis HP, Laptop, PC & Printer",
  description:
    "Rentang biaya servis HP, laptop, PC, dan printer di Nexora Data Pulo Gebang. Pilih perangkat dan keluhan untuk melihat estimasi, lalu konfirmasi lewat WhatsApp.",
  alternates: { canonical: "/tarif" },
  openGraph: {
    title: "Estimasi Biaya Servis · Nexora Data",
    description:
      "Estimasi biaya servis HP, laptop, PC, dan printer di Jakarta Timur. Diagnosa gratis dan harga disepakati sebelum dikerjakan.",
    url: "/tarif",
  },
};

export default async function TarifPage() {
  const { estimates, priceRows } = await getPublicRates();

  return (
    <>
      <Section tone="paper" className="page-top">
        <div className="container-page pb-10 md:pb-14">
          <Reveal>
            <h1 className="display-xl text-[clamp(2.2rem,5vw,3.6rem)] text-ink"><ShinyText>Estimasi biaya</ShinyText><span className="sr-only"> servis HP, laptop, PC &amp; printer</span></h1>
          </Reveal>
          <Reveal delay={60}>
            <p className="mt-4 max-w-[58ch] text-[17px] leading-relaxed text-ink-soft">
              Pilih perangkat dan keluhan yang paling mendekati. Angka ini dari
              kasus yang paling sering kami tangani, bukan penawaran final.
            </p>
          </Reveal>
        </div>
      </Section>

      <Section tone="paper">
        <div className="container-page pb-14 md:pb-20">
          <Reveal>
            <Estimate estimates={estimates} />
          </Reveal>
        </div>
      </Section>

      <PriceTable estimates={estimates} priceRows={priceRows} />

      <Section tone="navy">
        <div className="container-page section-pad">
          <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <h2 className="display-lg text-[clamp(1.6rem,2.8vw,2.2rem)] text-white"><ShinyText>Pembayaran setelah perangkat dites</ShinyText></h2>
              <p className="mt-3 max-w-[52ch] text-[16px] leading-relaxed text-dim">
                Tunai, transfer bank, dan QRIS. Pembayaran dilakukan setelah
                kamu pastikan kondisi perangkat sesuai kesepakatan.
              </p>
              <p className="mt-3 text-[14px] text-dim">
                Buka {site.hours.days.toLowerCase()}, {site.hours.open}–
                {site.hours.close}.
              </p>
              <Link
                href="/faq"
                className="mt-4 inline-block text-[14px] font-semibold text-white underline underline-offset-4"
              >
                Baca pertanyaan umum
              </Link>
            </div>

            <StarBorder
              as="a"
              href={waDefault}
              target="_blank"
              rel="noopener noreferrer"
              backgroundColor="#25D366"
              textColor="#090B10"
              borderColor="rgba(9,11,16,0.18)"
              radius={999}
              className="w-fit text-[15px] font-semibold"
            >
              <BrandWhatsAppIcon className="h-5 w-5" />
              Tanya estimasi
            </StarBorder>
          </div>
        </div>
      </Section>
    </>
  );
}
