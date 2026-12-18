import type { Metadata } from "next";
import Image from "next/image";
import ShinyText from "@/components/ShinyText";
import Link from "next/link";
import { MapPin, Phone } from "lucide-react";
import { Reveal } from "@/components/reveal";
import Timeline from "@/components/ui/timeline-05";
import { Section } from "@/components/ui/section";
import StarBorder from "@/components/StarBorder";
import { BrandWhatsAppIcon } from "@/components/ui/whatsapp-icon";
import {
  aboutAdvantages,
  aboutCommitment,
  aboutStory,
  aboutTeam,
  aboutValues,
  capabilities,
  processSteps,
  promiseItems,
} from "@/lib/content";
import { mapsLinkUrl, site, waDefault } from "@/lib/site";

export const metadata: Metadata = {
  title: "Tentang Nexora Data",
  description:
    "Nexora Data melayani servis HP, laptop, PC, dan printer di Pulo Gebang, Jakarta Timur. Diagnosa gratis, harga disepakati sebelum dikerjakan, garansi panjang.",
  alternates: { canonical: "/tentang" },
  openGraph: {
    title: "Tentang Nexora Data · Servis di Jakarta Timur",
    description:
      "Cara kerja, prinsip, dan cakupan layanan Nexora Data di Pulo Gebang, Cakung.",
    url: "/tentang",
  },
};

export default function TentangPage() {
  return (
    <>
      <Section tone="paper" className="page-top">
        <div className="container-page pb-12 md:pb-16">
          <div className="grid gap-8 lg:grid-cols-[1fr_0.8fr] lg:gap-16">
            <Reveal>
              <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-electric">
                Cepat. Pintar. Terlindungi.
              </p>
              <h1 className="display-xl mt-3 text-[clamp(2.2rem,5vw,3.6rem)] text-ink">
                <ShinyText>Tentang kami</ShinyText> <br/>
                <ShinyText>Nexora Data</ShinyText>
              </h1>
              <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-ink-soft">
                Nexora Data melayani perbaikan HP, laptop, PC, dan printer di
                Pulo Gebang, Cakung, Jakarta Timur. Pengerjaan dilakukan di
                toko, bukan dikirim ke pihak ketiga.
              </p>
              <p className="mt-3 max-w-[56ch] text-[16px] leading-relaxed text-ink-soft">
                Kami mulai dari diagnosa, menyebutkan rincian biaya, lalu
                mengerjakan setelah kamu setuju. Setiap pekerjaan ditutup
                garansi {site.guarantee} untuk jasa dan part yang kami pasang.
              </p>
            </Reveal>

            <Reveal delay={80} variant="right">
              <div className="rounded-2xl border border-line bg-white p-6">
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-ink-soft">
                  <ShinyText>Kunjungi toko</ShinyText>
                </h2>
                <address className="mt-4 not-italic text-[15px] leading-relaxed text-ink">
                  {site.address.line1}
                  <br />
                  {site.address.line2}
                  <br />
                  {site.address.city} {site.address.postal}
                </address>
                <p className="mt-4 text-[15px] leading-relaxed text-ink">
                  {site.hours.days}, {site.hours.open}–{site.hours.close}
                </p>
                <p className="mt-1 text-[14px] text-ink-soft">
                  {site.hours.note}
                </p>
                <div className="mt-5 flex flex-col gap-2 text-[15px] font-semibold">
                  <a
                    href={mapsLinkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-electric hover:text-navy"
                  >
                    <MapPin aria-hidden="true" className="h-4 w-4" />
                    Buka di Google Maps
                  </a>
                  <a
                    href={`tel:+${site.phone.intl}`}
                    className="inline-flex items-center gap-2 text-ink hover:text-electric"
                  >
                    <Phone aria-hidden="true" className="h-4 w-4" />
                    {site.phone.display}
                  </a>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </Section>

      <Section tone="paper" className="border-t border-line">
        <div className="container-page section-pad max-w-[72ch]">
          <Reveal>
            <h2 className="display-lg text-[clamp(1.8rem,3.2vw,2.6rem)] text-ink">
              <ShinyText>Cerita kami</ShinyText>
            </h2>
          </Reveal>
          <div className="mt-6 space-y-4">
            {aboutStory.map((paragraph, index) => (
              <Reveal key={index} delay={index * 50}>
                <p className="text-[16px] leading-relaxed text-ink-soft">
                  {paragraph}
                </p>
              </Reveal>
            ))}
          </div>
        </div>
      </Section>

      <Section tone="paper" className="border-t border-line">
        <div className="container-page section-pad grid grid-cols-12 gap-y-10 md:gap-x-14">
          <div className="col-span-12 md:sticky md:top-[112px] md:col-span-4 md:self-start">
            <Reveal>
              <h2 className="display-lg text-[clamp(1.8rem,3.2vw,2.6rem)] text-ink">
                <ShinyText>Cara kami bekerja</ShinyText>
              </h2>
            </Reveal>

            <Reveal delay={70}>
              <p className="mt-3 max-w-[34ch] text-[15px] leading-relaxed text-ink-soft">
                Empat langkah dari keluhan sampai perangkat kembali dengan
                garansi. Tidak ada biaya sebelum harga disepakati.
              </p>
            </Reveal>
          </div>

          <div className="col-span-12 md:col-span-8">
            <Timeline
              className="mx-auto max-w-none px-0 py-0 md:py-0"
              steps={processSteps.map((step) => ({
                title: step.title,
                description: step.description,
              }))}
            />
          </div>
        </div>
      </Section>

      <Section tone="navy">
        <div className="container-page section-pad">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <Reveal>
              <h2 className="display-lg text-[clamp(1.8rem,3.2vw,2.6rem)] text-white">
                <ShinyText>Prinsip kerja</ShinyText>
              </h2>
              <p className="mt-4 max-w-[34ch] text-[16px] leading-relaxed text-dim">
                Tiga hal yang selalu kami sampaikan sebelum perangkat dibongkar.
              </p>
            </Reveal>

            <dl className="grid gap-6 sm:grid-cols-3">
              {promiseItems.map((item, index) => (
                <div key={item.term}>
                  <Reveal delay={index * 50}>
                    <dt className="font-display text-[18px] font-semibold text-white">
                      {item.term}
                    </dt>
                    <dd className="mt-2 text-[14px] leading-relaxed text-dim">
                      {item.detail}
                    </dd>
                  </Reveal>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </Section>

      <Section tone="paper" className="border-t border-line">
        <div className="container-page section-pad">
          <Reveal>
            <h2 className="display-lg text-[clamp(1.8rem,3.2vw,2.6rem)] text-ink">
              <ShinyText>Nilai yang kami pegang</ShinyText>
            </h2>
            <p className="mt-3 max-w-[58ch] text-[15px] leading-relaxed text-ink-soft">
              Empat nilai yang menjadi dasar setiap pekerjaan kami.
            </p>
          </Reveal>

          <dl className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {aboutValues.map((item, index) => (
              <div key={item.term} className="rounded-2xl border border-line bg-white p-5">
                <Reveal delay={index * 50}>
                  <dt className="font-display text-[17px] font-semibold text-ink">
                    {item.term}
                  </dt>
                  <dd className="mt-2 text-[14px] leading-relaxed text-ink-soft">
                    {item.detail}
                  </dd>
                </Reveal>
              </div>
            ))}
          </dl>
        </div>
      </Section>

      <Section tone="paper" className="border-t border-line">
        <div className="container-page section-pad">
          <Reveal>
            <h2 className="display-lg text-[clamp(1.8rem,3.2vw,2.6rem)] text-ink">
              <ShinyText>Kenapa memilih kami</ShinyText>
            </h2>
            <p className="mt-3 max-w-[58ch] text-[15px] leading-relaxed text-ink-soft">
              Hal-hal yang selalu kami sampaikan sebelum perangkat dibongkar.
            </p>
          </Reveal>

          <ul className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {aboutAdvantages.map((item, index) => (
              <li key={item.title}>
                <Reveal delay={index * 50}>
                  <h3 className="font-display text-[17px] font-semibold text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-[14px] leading-relaxed text-ink-soft">
                    {item.detail}
                  </p>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section tone="paper" className="border-t border-line">
        <div className="container-page section-pad max-w-[72ch]">
          <Reveal>
            <h2 className="display-lg text-[clamp(1.8rem,3.2vw,2.6rem)] text-ink">
              <ShinyText>Tim & keahlian</ShinyText>
            </h2>
          </Reveal>
          <Reveal delay={70}>
            <p className="mt-5 text-[16px] leading-relaxed text-ink-soft">
              {aboutTeam}
            </p>
          </Reveal>

          <Reveal delay={120} className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              {
                src: "/images/foto_service_pc/pc-rakit.webp",
                alt: "Teknisi merakit PC di meja kerja Nexora Data",
              },
              {
                src: "/images/foto_service_laptop/laptop-solder.webp",
                alt: "Teknisi menyolder komponen board laptop di meja kerja",
              },
              {
                src: "/images/dokumentasi/teknisi-angkut-printer.webp",
                alt: "Teknisi Nexora Data mengangkut printer pelanggan",
              },
            ].map((photo) => (
              <div
                key={photo.src}
                className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-paper-deep"
              >
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  sizes="(min-width: 640px) 32vw, 100vw"
                  className="object-cover"
                />
              </div>
            ))}
          </Reveal>
        </div>
      </Section>

      <Section tone="paper">
        <div className="container-page section-pad">
          <Reveal>
            <h2 className="display-lg text-[clamp(1.8rem,3.2vw,2.6rem)] text-ink">
              <ShinyText>Yang kami tangani</ShinyText>
            </h2>
            <p className="mt-3 max-w-[58ch] text-[15px] leading-relaxed text-ink-soft">
              Kalau kerusakannya belum ada di daftar, tanyakan lewat WhatsApp.
              Diagnosa gratis dan kamu tetap boleh pulang tanpa perbaikan.
            </p>
          </Reveal>

          <ul className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {capabilities.map((item, index) => (
              <li key={item.title}>
                <Reveal delay={index * 50}>
                  <h3 className="font-display text-[17px] font-semibold text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-[14px] leading-relaxed text-ink-soft">
                    {item.description}
                  </p>
                </Reveal>
              </li>
            ))}
          </ul>

          <div className="mt-10 flex flex-wrap items-center gap-4">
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
              Tanya lewat WhatsApp
            </StarBorder>
            <Link
              href="/layanan"
              className="text-[15px] font-semibold text-ink underline underline-offset-4 hover:text-electric"
            >
              Lihat detail layanan
            </Link>
          </div>
        </div>
      </Section>

      <Section tone="navy">
        <div className="container-page section-pad max-w-[72ch]">
          <Reveal>
            <h2 className="display-lg text-[clamp(1.8rem,3.2vw,2.6rem)] text-white">
              <ShinyText>Komitmen kami</ShinyText>
            </h2>
          </Reveal>
          <Reveal delay={70}>
            <p className="mt-5 text-[16px] leading-relaxed text-dim">
              {aboutCommitment}
            </p>
          </Reveal>
        </div>
      </Section>
    </>
  );
}