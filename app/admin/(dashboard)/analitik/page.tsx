import Link from "next/link";
import type { ReactNode } from "react";

import {
  AreaTrend,
  BarSeries,
  Donut,
} from "@/components/admin/chart-recharts";
import { ChartEmpty, RankBars } from "@/components/admin/charts";
import { buttonPrimary, inputClass } from "@/components/admin/form-controls";
import { Card, EmptyState, PageHeader, StatStrip } from "@/components/admin/ui";
import { requireOwnerPage } from "@/lib/admin/guard";
import { resolvePeriod, type Period } from "@/lib/admin/period";
import { loadAnalytics } from "@/lib/analytics/data";
import { getGa4Config } from "@/lib/analytics/env";
import { formatCount, formatDelta, formatSessionDuration } from "@/lib/analytics/report";
import { cn } from "@/lib/cn";

export const instant = false;
export const metadata = { title: "Analitik" };

const PERIOD_PRESETS = [
  { value: 7, label: "7 hari" },
  { value: 30, label: "30 hari" },
  { value: 90, label: "90 hari" },
  { value: 180, label: "6 bulan" },
  { value: 365, label: "1 tahun" },
  { value: 1095, label: "3 tahun" },
] as const;

const linkRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bjork-accent)]";

/** Kartu grafik dengan satu kalimat penjelasan apa & untuk apa. */
function ChartCard({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-[15px] font-bold text-[color:var(--bjork-text)]">
            {title}
          </h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-[color:var(--bjork-text-muted)]">
            {description}
          </p>
        </div>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </Card>
  );
}

function PeriodBar({ period }: { period: Period }) {
  return (
    <section
      aria-label="Pilih periode analitik"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[color:var(--bjork-border)] bg-[var(--bjork-surface)] px-3 py-2"
    >
      <div
        className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--bjork-panel)] p-1"
        role="group"
        aria-label="Periode cepat"
      >
        {PERIOD_PRESETS.map((preset) => {
          const active = period.preset === preset.value;
          return (
            <Link
              key={preset.value}
              href={`/admin/analitik?periode=${preset.value}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-[var(--blk-accent-fill)] text-[color:var(--blk-accent-fill-ink)] shadow-sm shadow-blue-500/20"
                  : "text-[color:var(--bjork-text-muted)] hover:bg-[var(--bjork-surface-hover)] hover:text-[color:var(--bjork-text)]",
                linkRing,
              )}
            >
              {preset.label}
            </Link>
          );
        })}
      </div>

      <form method="get" className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-[11px] font-medium text-[color:var(--bjork-text-muted)]">
          Dari
          <input
            type="date"
            name="dari"
            defaultValue={period.startKey}
            className={cn(inputClass, "w-auto py-1.5 text-xs")}
          />
        </label>
        <label className="flex items-center gap-1.5 text-[11px] font-medium text-[color:var(--bjork-text-muted)]">
          Sampai
          <input
            type="date"
            name="sampai"
            defaultValue={period.endKey}
            className={cn(inputClass, "w-auto py-1.5 text-xs")}
          />
        </label>
        <button
          type="submit"
          className={cn(buttonPrimary, "min-h-0 px-2.5 py-1.5 text-xs")}
        >
          Tampilkan
        </button>
        <span className="text-[11px] text-[color:var(--bjork-text-faint)]">
          Aktif: {period.label}
        </span>
      </form>
    </section>
  );
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ periode?: string; dari?: string; sampai?: string }>;
}) {
  await requireOwnerPage();

  const period = resolvePeriod(await searchParams, new Date());
  const header = (
    <PageHeader
      eyebrow="Khusus owner"
      title="Analitik"
      description="Statistik kunjungan situs dari Google Analytics 4."
    />
  );
  const unconfigured = (
    <>
      {header}
      <Card>
        <EmptyState
          title="Analitik belum dikonfigurasi"
          description="Isi env NEXT_PUBLIC_GA_MEASUREMENT_ID, GA4_PROPERTY_ID, dan GA4_SERVICE_ACCOUNT_KEY di .env.local atau hosting, lalu restart server."
        />
      </Card>
    </>
  );

  if (!getGa4Config()) return unconfigured;

  const result = await loadAnalytics(period);
  if ("unconfigured" in result) return unconfigured;

  if ("error" in result) {
    return (
      <>
        {header}
        <PeriodBar period={period} />
        <p
          role="alert"
          className="rounded-lg border border-[var(--blk-error)]/35 bg-[var(--blk-error-soft)] px-4 py-3 text-sm text-[color:var(--blk-error)]"
        >
          Gagal memuat analitik: {result.error}
        </p>
      </>
    );
  }

  const { summary, previous, trend, topPages, channels, devices, hours, landingPages, events } =
    result.data;
  const hasTrend =
    trend.users.some((point) => point.value > 0) ||
    trend.pageViews.some((point) => point.value > 0);
  const hasHours = hours.some((point) => point.value > 0);

  return (
    <>
      {header}
      <PeriodBar period={period} />
      <StatStrip
        items={[
          {
            label: "Pengunjung",
            value: formatCount(summary.users),
            hint: formatDelta(summary.users, previous.users),
          },
          {
            label: "Tampilan halaman",
            value: formatCount(summary.pageViews),
            hint: formatDelta(summary.pageViews, previous.pageViews),
          },
          {
            label: "Sesi",
            value: formatCount(summary.sessions),
            hint: formatDelta(summary.sessions, previous.sessions),
          },
          {
            label: "Rata-rata durasi sesi",
            value: formatSessionDuration(summary.avgSessionSeconds),
            hint: "Per sesi",
          },
        ]}
      />
      <p className="text-[11.5px] leading-relaxed text-[color:var(--bjork-text-muted)]">
        Empat angka utama periode ini. Persentase di bawah angka membandingkan
        dengan periode sebelumnya yang sama panjang.
      </p>

      <ChartCard
        title="Tren kunjungan"
        description="Jumlah pengunjung dan tampilan halaman tiap hari atau bulan. Dipakai untuk melihat lonjakan kunjungan dan dampak promosi."
        action={
          <div className="flex flex-wrap gap-3 text-[11px] text-[color:var(--bjork-text-muted)]">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[var(--bjork-chart-primary)]" />
              Pengunjung
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[var(--bjork-chart-secondary)]" />
              Tampilan halaman
            </span>
          </div>
        }
      >
        {hasTrend ? (
          <AreaTrend
            points={trend.users}
            secondary={trend.pageViews}
            format="number"
            primaryName="Pengunjung"
            secondaryName="Tampilan halaman"
            ariaLabel="Tren pengunjung dan tampilan halaman"
            tone="var(--bjork-chart-primary)"
            secondaryTone="var(--bjork-chart-secondary)"
          />
        ) : (
          <ChartEmpty>Belum ada data kunjungan pada periode ini.</ChartEmpty>
        )}
      </ChartCard>

      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard
          title="Halaman terpopuler"
          description="Halaman yang paling sering dilihat pengunjung. Menunjukkan konten yang paling dicari."
        >
          {topPages.length === 0 ? (
            <ChartEmpty>Belum ada data halaman.</ChartEmpty>
          ) : (
            <RankBars
              items={topPages.map((page) => ({
                label: page.path,
                value: page.pageViews,
                hint: `${formatCount(page.users)} pengunjung`,
              }))}
              formatValue={formatCount}
              ariaLabel="Halaman terpopuler"
            />
          )}
        </ChartCard>

        <ChartCard
          title="Halaman masuk"
          description="Halaman pertama yang dibuka pengunjung saat memulai sesi. Menunjukkan pintu masuk utama situs."
        >
          {landingPages.length === 0 ? (
            <ChartEmpty>Belum ada data halaman masuk.</ChartEmpty>
          ) : (
            <RankBars
              items={landingPages.map((page) => ({
                label: page.label,
                value: page.value,
                hint: `${formatCount(page.value)} sesi`,
              }))}
              formatValue={formatCount}
              ariaLabel="Halaman masuk"
            />
          )}
        </ChartCard>

        <ChartCard
          title="Sumber trafik"
          description="Kanal asal sesi: pencarian, media sosial, langsung, atau rujukan. Untuk menilai kanal yang mendatangkan kunjungan."
        >
          {channels.length === 0 ? (
            <ChartEmpty>Belum ada data sumber trafik.</ChartEmpty>
          ) : (
            <Donut
              segments={channels.map((item) => ({
                label: item.label,
                value: item.value,
              }))}
              format="number"
              centerLabel="sesi"
            />
          )}
        </ChartCard>

        <ChartCard
          title="Jenis perangkat"
          description="Porsi sesi dari ponsel, komputer, dan tablet. Untuk memastikan situs nyaman di perangkat yang paling dipakai."
        >
          {devices.length === 0 ? (
            <ChartEmpty>Belum ada data perangkat.</ChartEmpty>
          ) : (
            <Donut
              segments={devices.map((item) => ({
                label: item.label,
                value: item.value,
              }))}
              format="number"
              centerLabel="sesi"
            />
          )}
        </ChartCard>

        <ChartCard
          title="Jam ramai (WIB)"
          description="Sebaran sesi menurut jam kunjungan (WIB). Untuk memilih jam layanan dan jadwal promosi."
        >
          {hasHours ? (
            <BarSeries
              points={hours}
              format="number"
              ariaLabel="Sesi per jam"
            />
          ) : (
            <ChartEmpty>Belum ada data jam kunjungan.</ChartEmpty>
          )}
        </ChartCard>

        <ChartCard
          title="Aksi penting pengunjung"
          description="Berapa kali pengunjung mengklik WhatsApp, menelepon, mengirim email, atau mengirim form booking dan kontak. Untuk mengukur kunjungan yang berujung menghubungi toko."
        >
          {events.length === 0 ? (
            <ChartEmpty>
              Belum ada aksi penting yang tercatat. Data mulai terkumpul setelah
              situs diperbarui.
            </ChartEmpty>
          ) : (
            <RankBars
              items={events.map((item) => ({
                label: item.label,
                value: item.value,
              }))}
              formatValue={formatCount}
              ariaLabel="Aksi penting pengunjung"
            />
          )}
        </ChartCard>
      </div>

      <p className="text-xs text-[color:var(--bjork-text-muted)]">
        Data dari Google Analytics 4, diperbarui tiap ±15 menit. Data hari ini
        bisa belum lengkap.
      </p>
    </>
  );
}


