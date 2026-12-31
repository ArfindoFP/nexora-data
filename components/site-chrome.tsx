"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { WordmarkFooter } from "@/components/ui/wordmark-footer";
import { SiteHeader } from "@/components/site-header";
import { ScrollProgress } from "@/components/ui/scroll-progress";
import { SiteNavMobile } from "@/components/site-nav-mobile";
import { WhatsAppFab } from "@/components/whatsapp-fab";
import { OpenStatus } from "@/components/home/open-status";
import { site, waDefault } from "@/lib/site";
import { imageCredits } from "@/lib/media";
import { CONSENT_OPEN_EVENT } from "@/lib/analytics/consent";

/** Header, footer, and mobile tabs do not render inside the admin panel or the welcome gate. */
export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  if (pathname.startsWith("/admin") || pathname === "/selamat-datang") {
    return <>{children}</>;
  }

  return (
    <>
      <ScrollProgress />
      <SiteHeader />
      <div className="pb-[calc(140px+env(safe-area-inset-bottom))] lg:pb-0">
        <main id="konten">{children}</main>
        <div className="mx-auto max-w-[1200px] px-6 pb-2 text-[12px] leading-relaxed text-ink-soft md:px-10">
          Foto di situs ini berasal dari koleksi terbuka:{" "}
          {imageCredits.map((credit, index) => (
            <span key={credit.title}>
              {index > 0 ? " · " : " "}
              <a href={credit.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                {credit.title}
              </a>{" "}
              oleh {credit.author} ({credit.licence})
            </span>
          ))}
          .
        </div>
        <WordmarkFooter
          name="Nexora"
          logo={{ src: "/brand/logo-wordmark.png", width: 679, height: 264, alt: "Nexora Data" }}
          legalName={site.name}
          year={2026}
          description="Servis HP, laptop, PC, dan printer di Pulo Gebang. Diagnosa gratis, harga disepakati sebelum dikerjakan, bergaransi panjang."
          status={<OpenStatus tone="light" />}
          email={site.email.address}
          navLabel="Navigasi footer"
          columns={[
            {
              title: "Halaman",
              links: [
                { label: "Layanan", href: "/layanan" },
                { label: "Tarif", href: "/tarif" },
                { label: "Tentang", href: "/tentang" },
                { label: "FAQ", href: "/faq" },
                { label: "Cek status servis", href: "/cek-status" },
                { label: "Kontak", href: "/kontak" },
                { label: "Ketentuan layanan", href: "/ketentuan" },
                { label: "Kebijakan privasi", href: "/kebijakan-privasi" },
                {
                  label: "Pengaturan cookie",
                  onClick: () =>
                    window.dispatchEvent(new Event(CONSENT_OPEN_EVENT)),
                },
              ],
            },
            {
              title: "Kunjungi",
              links: [
                { label: "Google Maps", href: site.address.url },
                { label: site.phone.display, href: `tel:+${site.phone.intl}` },
                { label: site.instagram.handle, href: site.instagram.url },
                { label: "WhatsApp", href: waDefault },
              ],
            },
          ]}
          credit={{ label: "Kembali ke atas", href: "#konten" }}
        />
      </div>
      <SiteNavMobile />
      <WhatsAppFab />
    </>
  );
}