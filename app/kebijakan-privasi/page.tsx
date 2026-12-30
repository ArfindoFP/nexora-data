import type { Metadata } from "next";
import { Section } from "@/components/ui/section";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Kebijakan Privasi",
  description:
    "Kebijakan privasi Nexora Data mengenai pengumpulan dan penggunaan data pengunjung situs.",
};

export default function KebijakanPrivasiPage() {
  return (
    <Section tone="paper" className="py-16 md:py-24">
      <div className="mx-auto max-w-3xl px-6 md:px-10">
        <h1 className="font-display text-[clamp(1.8rem,3.4vw,2.6rem)] font-bold tracking-[-0.02em] text-ink">
          Kebijakan Privasi
        </h1>

        <p className="mt-6 text-[15px] leading-relaxed text-ink-soft">
          Terakhir diperbarui: 30 Desember 2026
        </p>

        <section className="mt-10">
          <h2 className="font-display text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em] text-ink">
            Pendahuluan
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
            Nexora Data berkomitmen untuk melindungi privasi pengunjung situs
            web kami. Kebijakan privasi ini menjelaskan jenis informasi yang
            kami kumpulkan melalui situs{" "}
            <span className="font-mono text-[14px]">{site.url}</span> dan
            bagaimana kami menggunakannya.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em] text-ink">
            Data yang Kami Kumpulkan
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
            Kami menggunakan Google Analytics untuk memahami bagaimana
            pengunjung menggunakan situs kami. Google Analytics mengumpulkan
            informasi berikut secara otomatis:
          </p>
          <ul className="mt-4 list-inside list-disc space-y-2 text-[15px] leading-relaxed text-ink-soft">
            <li>Halaman yang Anda kunjungi dan waktu kunjungan</li>
            <li>
              Informasi perangkat (jenis browser, sistem operasi, ukuran layar)
            </li>
            <li>Lokasi geografis umum (tingkat kota)</li>
            <li>Sumber referral (dari mana Anda menemukan situs kami)</li>
          </ul>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em] text-ink">
            Data yang TIDAK Kami Kumpulkan
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
            Kami tidak mengumpulkan atau menyimpan:
          </p>
          <ul className="mt-4 list-inside list-disc space-y-2 text-[15px] leading-relaxed text-ink-soft">
            <li>Nama lengkap atau identitas pribadi</li>
            <li>Alamat email (kecuali Anda menghubungi kami secara langsung)</li>
            <li>Nomor telepon atau alamat rumah</li>
            <li>Informasi kartu kredit atau data keuangan</li>
          </ul>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em] text-ink">
            Tujuan Penggunaan Data
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
            Data yang kami kumpulkan digunakan hanya untuk:
          </p>
          <ul className="mt-4 list-inside list-disc space-y-2 text-[15px] leading-relaxed text-ink-soft">
            <li>Menganalisis pola penggunaan situs web</li>
            <li>Meningkatkan konten dan navigasi situs</li>
            <li>Memahami kebutuhan pelanggan kami</li>
          </ul>
          <p className="mt-4 text-[15px] font-semibold text-ink">
            Data tidak dijual, diperdagangkan, atau dibagikan kepada pihak
            ketiga untuk tujuan pemasaran.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em] text-ink">
            Pihak Ketiga
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
            Situs kami menggunakan Google Analytics, sebuah layanan analisis web
            dari Google LLC. Google Analytics menggunakan cookie untuk membantu
            kami menganalisis penggunaan situs. Informasi yang dihasilkan oleh
            cookie tentang penggunaan situs Anda (termasuk alamat IP) akan
            dikirimkan ke dan disimpan oleh Google di server mereka.
          </p>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
            Untuk informasi lebih lanjut tentang bagaimana Google menggunakan
            data, kunjungi:{" "}
            <a
              href="https://policies.google.com/technologies/partner-sites"
              target="_blank"
              rel="noopener noreferrer"
              className="text-electric underline decoration-electric/40 underline-offset-2 transition-colors hover:text-electric-soft hover:decoration-electric-soft/60"
            >
              Google Privacy & Terms
            </a>
          </p>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em] text-ink">
            Hak Anda
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
            Anda memiliki hak untuk:
          </p>
          <ul className="mt-4 list-inside list-disc space-y-2 text-[15px] leading-relaxed text-ink-soft">
            <li>
              <strong>Menolak tracking:</strong> Anda dapat menolak penggunaan
              Google Analytics dengan mengklik tombol &quot;Tolak&quot; pada
              banner cookie consent saat pertama kali mengunjungi situs kami.
            </li>
            <li>
              <strong>Menghapus data:</strong> Anda dapat menghapus cookie
              browser dan data lokal kapan saja melalui pengaturan browser Anda.
            </li>
            <li>
              <strong>Mengubah pilihan:</strong> Hapus data browser untuk
              mengatur ulang preferensi consent Anda.
            </li>
          </ul>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em] text-ink">
            Kontak
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
            Jika Anda memiliki pertanyaan tentang kebijakan privasi ini atau
            ingin mengajukan permintaan terkait data Anda, silakan hubungi kami:
          </p>
          <ul className="mt-4 space-y-2 text-[15px] leading-relaxed text-ink-soft">
            <li>
              <strong>WhatsApp:</strong>{" "}
              <a
                href={`https://wa.me/${site.phone.intl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-electric underline decoration-electric/40 underline-offset-2 transition-colors hover:text-electric-soft hover:decoration-electric-soft/60"
              >
                {site.phone.display}
              </a>
            </li>
            <li>
              <strong>Alamat:</strong> {site.address.full}
            </li>
          </ul>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold tracking-[-0.02em] text-ink">
            Perubahan Kebijakan
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
            Kami dapat memperbarui kebijakan privasi ini dari waktu ke waktu.
            Setiap perubahan akan dipublikasikan di halaman ini dengan tanggal
            pembaruan yang baru. Kami mendorong Anda untuk meninjau kebijakan
            ini secara berkala.
          </p>
        </section>
      </div>
    </Section>
  );
}
