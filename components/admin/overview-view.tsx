import { Activity, ChevronDown, Clock, MessageSquareQuote, Package, TrendingUp, Wallet, Wrench } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import {
  AreaTrend,
  BarSeries,
  Donut,
} from "@/components/admin/chart-recharts";
import {
  ChartEmpty,
  RankBars,
  Sparkline,
  StatDelta,
  type Point,
} from "@/components/admin/charts";
import { buttonPrimary, inputClass } from "@/components/admin/form-controls";
import {
  EmptyState,
  InvoiceStatusBadge,
  ServiceStatusBadge,
} from "@/components/admin/ui";
import { formatDateTime, formatRupiah } from "@/lib/admin/format";
import { overviewRoleAccess } from "@/lib/admin/overview";
import type { Period } from "@/lib/admin/period";
import type { Invoice, Order, Sparepart, StaffRole } from "@/lib/admin/types";
import { cn } from "@/lib/cn";

export type OverviewData = {
  name: string;
  today: string;
  activeOrders: number;
  waitingApproval: number;
  inProgress: number;
  orderDelta: number | null;
  pendingTestimonials: number;
  ordersTrend: Point[];
  activeOrdersTrend: Point[];
  bookingsTrend: Point[];
  turnaround: Point[];
  latePercent: Point[];
  statusBreakdown: { label: string; value: number; color?: string }[];
  deviceMix: Point[];
  bookingStatus: Point[];
  technicianLoad: Point[];
  funnel: Array<{ label: string; value: number; hint: string }>;
  stockUsage: Array<{ label: string; value: number; hint: string }>;
  conversion: Array<{ label: string; value: number; hint: string }>;
  lowStock: Sparepart[];
  recentOrders: Order[];
  recentInvoices: Invoice[];
  unpaid?: { count: number; total: number };
  ownerFinance?: {
    pendingCancel: number;
    paidTotal: number;
    paidDelta: number | null;
    revenueTrend: Point[];
    paymentMix: Point[];
    aging: Array<{ label: string; value: number; hint: string }>;
  };
};

const linkRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bjork-accent)]";

const PERIOD_PRESETS = [
  { value: 7, label: "7 hari" },
  { value: 30, label: "30 hari" },
  { value: 90, label: "90 hari" },
  { value: 180, label: "6 bulan" },
  { value: 365, label: "1 tahun" },
  { value: 1095, label: "3 tahun" },
] as const;

const BUCKET_WORD = {
  hari: "hari",
  minggu: "minggu",
  bulan: "bulan",
} as const;

function hasValue(points: Point[]): boolean {
  return points.some((point) => point.value > 0);
}

function PeriodBar({ period }: { period: Period }) {
  return (
    <section
      aria-label="Pilih periode chart"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-zinc-900/70 px-3 py-2"
    >
      <div
        className="flex flex-wrap items-center gap-1 rounded-lg bg-white/[0.03] p-1"
        role="group"
        aria-label="Periode cepat"
      >
        {PERIOD_PRESETS.map((preset) => {
          const active = period.preset === preset.value;
          return (
            <Link
              key={preset.value}
              href={`/admin?periode=${preset.value}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-blue-500 text-white shadow-sm shadow-blue-500/20"
                  : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100",
                linkRing,
              )}
            >
              {preset.label}
            </Link>
          );
        })}
      </div>

      <form method="get" className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
          Dari
          <input
            type="date"
            name="dari"
            defaultValue={period.startKey}
            className={cn(inputClass, "w-auto py-1.5 text-xs")}
          />
        </label>
        <label className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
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
          Terapkan
        </button>
        <span className="text-[11px] text-zinc-500">Aktif: {period.label}</span>
      </form>
    </section>
  );
}

function Metric({
  label,
  value,
  hint,
  href,
  delta,
  series,
  icon,
  iconClass,
}: {
  label: string;
  value: string | number;
  hint?: string;
  href: string;
  delta?: number | null;
  series?: Point[];
  icon: ReactNode;
  iconClass: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-zinc-900/70 p-5 transition-colors duration-150 hover:border-white/20 hover:bg-white/[0.04]",
        linkRing,
      )}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0 text-[13px] font-medium text-zinc-400">
          {label}
        </span>
        <span
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-lg [&_svg]:size-4",
            iconClass,
          )}
        >
          {icon}
        </span>
      </span>
      <span className="mt-3 truncate font-display text-[26px] font-bold leading-none tracking-tight tabular-nums text-zinc-50">
        {value}
      </span>
      {delta !== undefined ? (
        <span className="mt-2">
          <StatDelta value={delta} compareLabel="paruh pertama periode" />
        </span>
      ) : hint ? (
        <span className="mt-2 text-[12px] leading-snug text-[color:var(--bjork-text-soft)]">
          {hint}
        </span>
      ) : null}
      {series && series.length > 1 ? (
        <span className="mt-3 block">
          <Sparkline points={series} />
        </span>
      ) : null}
    </Link>
  );
}

function Panel({
  title,
  description,
  action,
  className,
  children,
}: {
  title: string;
  description?: string;
  action?: { href: string; label: string };
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        "min-w-0 rounded-xl border border-white/10 bg-zinc-900/50",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-5">
        <div className="min-w-0">
          <h2 className="text-[13.5px] font-semibold">{title}</h2>
          {description ? (
            <p className="mt-0.5 text-[12px] text-zinc-400">
              {description}
            </p>
          ) : null}
        </div>
        {action ? (
          <Link
            href={action.href}
            className={cn(
              "shrink-0 rounded-md text-[12px] font-medium text-[color:var(--blk-accent-ink)] transition-colors hover:text-[color:var(--bjork-text)]",
              linkRing,
            )}
          >
            {action.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Section({
  title,
  description,
  defaultOpen = false,
  children,
}: {
  title: string;
  description: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details
      open={defaultOpen}
      className="group rounded-xl border border-[color:var(--bjork-border)] bg-white/[0.02]"
    >
      <summary
        className={cn(
          "flex cursor-pointer list-none items-start justify-between gap-3 rounded-xl px-4 py-3 hover:bg-white/[0.04]",
          linkRing,
        )}
      >
        <span className="min-w-0">
          <span className="block font-display text-[15px] font-bold tracking-[-0.01em]">
            {title}
          </span>
          <span className="mt-0.5 block text-[12px] text-[color:var(--bjork-text-muted)]">
            {description}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-[color:var(--bjork-text-faint)] transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <div className="grid grid-cols-1 gap-4 px-3 pb-3 @4xl/main:grid-cols-2">
        {children}
      </div>
    </details>
  );
}

export function OverviewView({
  data,
  period,
  role,
}: {
  data: OverviewData;
  period: Period;
  role: StaffRole;
}) {
  const bucketWord = BUCKET_WORD[period.bucket];
  const showAverages = period.days >= 30;
  const access = overviewRoleAccess(role);
  const ownerFinance = data.ownerFinance;
  const isTechnician = access.technicianScope;
  const mainGridClass = access.ownerFinance
    ? "lg:grid-cols-4"
    : data.unpaid
      ? "lg:grid-cols-3"
      : "lg:grid-cols-2";

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="mb-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[color:var(--blk-accent-ink)]">
            {data.today}
          </p>
          <h1 className="font-display text-[24px] font-bold leading-none tracking-[-0.03em]">
            Halo, {data.name || "Staf"}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/order"
            className={cn(
              "inline-flex items-center gap-1 rounded-lg bg-blue-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-blue-500/20 transition-colors hover:bg-blue-400",
              linkRing,
            )}
          >
            <span aria-hidden="true">+</span> Order servis
          </Link>
          {access.invoices ? (
            <Link
              href="/admin/invoice"
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.04]",
                linkRing,
              )}
            >
              Invoice
            </Link>
          ) : null}
        </div>
      </div>

      <PeriodBar period={period} />

      {ownerFinance && ownerFinance.pendingCancel > 0 ? (
        <Link
          href="/admin/order?status=pengajuan_batal"
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[color:var(--blk-warning)]/35 bg-[var(--blk-warning-soft)] px-4 py-3 text-[13px] text-[color:var(--blk-warning)]",
            linkRing,
          )}
        >
          <span>
            <strong>{ownerFinance.pendingCancel}</strong> pengajuan pembatalan
            order menunggu persetujuan owner.
          </span>
          <span className="font-semibold">Tinjau →</span>
        </Link>
      ) : null}

      <section
        aria-label="Angka utama"
        className={cn(
          "grid grid-cols-1 gap-4 sm:grid-cols-2",
          mainGridClass,
        )}
      >
        <Metric
          label="Order aktif"
          value={data.activeOrders}
          hint="Belum selesai/diambil"
          href="/admin/order"
          delta={data.orderDelta}
          series={data.activeOrdersTrend}
          icon={<Wrench aria-hidden="true" />}
          iconClass="bg-blue-500/10 text-blue-400"
        />
        <Metric
          label="Menunggu persetujuan"
          value={data.waitingApproval}
          hint="Perlu konfirmasi pelanggan"
          href="/admin/order"
          icon={<Clock aria-hidden="true" />}
          iconClass="bg-amber-500/10 text-amber-400"
        />
        {data.unpaid ? (
          <Metric
            label="Belum lunas"
            value={data.unpaid.count}
            hint={`Sisa ${formatRupiah(data.unpaid.total)}`}
            href="/admin/invoice"
            icon={<Wallet aria-hidden="true" />}
            iconClass="bg-rose-500/10 text-rose-400"
          />
        ) : null}
        {ownerFinance ? (
          <Metric
            label="Pendapatan"
            value={formatRupiah(ownerFinance.paidTotal)}
            hint={`Pembayaran masuk, ${period.label}`}
            href="/admin/invoice"
            delta={ownerFinance.paidDelta}
            series={ownerFinance.revenueTrend}
            icon={<TrendingUp aria-hidden="true" />}
            iconClass="bg-emerald-500/10 text-emerald-400"
          />
        ) : null}
      </section>

      <Section
        title="Tren"
        description={
          access.ownerFinance
            ? `Arus order, booking, dan uang per ${bucketWord} pada ${period.label}.`
            : `Arus order dan booking per ${bucketWord} pada ${period.label}.`
        }
        defaultOpen
      >
        <Panel
          title="Order masuk"
          description={`Jumlah order baru per ${bucketWord}. Cari lonjakan atau hari kosong untuk mengatur jadwal penerimaan.`}
          action={{ href: "/admin/order", label: "Lihat semua" }}
        >
          <div className="px-6 pb-6">
            {hasValue(data.ordersTrend) ? (
              <AreaTrend
                points={data.ordersTrend}
                format="orders"
                ariaLabel={`Order masuk per ${bucketWord} pada ${period.label}`}
              />
            ) : (
              <ChartEmpty>Belum ada order dalam rentang ini.</ChartEmpty>
            )}
          </div>
        </Panel>

        <Panel
          title="Booking vs order"
          description="Booking yang masuk dibanding order yang benar-benar dibuat. Garis putus-putus adalah order."
        >
          <div className="px-6 pb-6">
            {hasValue(data.bookingsTrend) || hasValue(data.ordersTrend) ? (
              <AreaTrend
                points={data.bookingsTrend}
                secondary={data.ordersTrend}
                format="number"
                primaryName="Booking"
                secondaryName="Order"
                ariaLabel={`Booking dan order per ${bucketWord} pada ${period.label}`}
              />
            ) : (
              <ChartEmpty>
                Belum ada booking atau order dalam rentang ini.
              </ChartEmpty>
            )}
          </div>
        </Panel>

        {ownerFinance ? (
          <Panel
            title="Pendapatan"
            description={`Pembayaran tercatat per ${bucketWord}, dasar rekonsiliasi kas.`}
            action={{ href: "/admin/invoice", label: "Invoice" }}
          >
            <div className="px-6 pb-6">
              {hasValue(ownerFinance.revenueTrend) ? (
                <BarSeries
                  points={ownerFinance.revenueTrend}
                  tone="var(--bjork-chart-secondary)"
                  format="currency"
                  ariaLabel={`Pendapatan per ${bucketWord} pada ${period.label}`}
                />
              ) : (
                <ChartEmpty>
                  Belum ada pembayaran dalam rentang ini.
                </ChartEmpty>
              )}
            </div>
          </Panel>
        ) : null}

        {showAverages ? (
          <Panel
            title="Lama servis"
            description={`Rata-rata hari dari order masuk sampai selesai per ${bucketWord}. Angka naik berarti operasi melambat.`}
          >
            <div className="px-6 pb-6">
              {hasValue(data.turnaround) ? (
                <AreaTrend
                  points={data.turnaround}
                  format="days"
                  ariaLabel={`Rata-rata lama servis per ${bucketWord}`}
                />
              ) : (
                <ChartEmpty>
                  Belum ada order selesai di rentang ini.
                </ChartEmpty>
              )}
            </div>
          </Panel>
        ) : null}

        {showAverages ? (
          <Panel
            title="SLA terlambat"
            description={`Persen order selesai yang melewati estimasi, per ${bucketWord}. Minggu tinggi berarti janji estimasi meleset.`}
          >
            <div className="px-6 pb-6">
              {hasValue(data.latePercent) ? (
                <BarSeries
                  points={data.latePercent}
                  tone="var(--blk-warning)"
                  format="percent"
                  ariaLabel={`Persen order terlambat per ${bucketWord}`}
                />
              ) : (
                <ChartEmpty>
                  Belum ada order selesai dengan estimasi di rentang ini.
                </ChartEmpty>
              )}
            </div>
          </Panel>
        ) : null}

        <Panel
          title="Komposisi perangkat"
          description={`Jumlah order per jenis perangkat pada ${period.label}. Dasar stok part dan pembagian keahlian.`}
        >
          <div className="px-6 pb-6">
            {hasValue(data.deviceMix) ? (
              <Donut
                segments={data.deviceMix}
                format="number"
                centerLabel="order"
                centerValue={data.deviceMix.reduce(
                  (total, item) => total + item.value,
                  0,
                )}
              />
            ) : (
              <ChartEmpty>
                Belum ada perangkat tercatat di rentang ini.
              </ChartEmpty>
            )}
          </div>
        </Panel>

        {ownerFinance ? (
          <Panel
            title="Metode bayar"
            description={`Total rupiah per metode pada ${period.label}. Siapkan kembalian dan QRIS sesuai porsi nyata.`}
          >
            <div className="px-6 pb-6">
              {hasValue(ownerFinance.paymentMix) ? (
                <RankBars
                  items={ownerFinance.paymentMix}
                  formatValue={(value) => formatRupiah(value)}
                  tone="var(--bjork-chart-secondary)"
                  ariaLabel={`Total pembayaran per metode pada ${period.label}`}
                />
              ) : (
                <ChartEmpty>
                  Belum ada pembayaran di rentang ini.
                </ChartEmpty>
              )}
            </div>
          </Panel>
        ) : null}

        <Panel
          title="Pemakaian sparepart"
          description={`Total qty keluar per sparepart, top 5, pada ${period.label}. Daftar restock berdasarkan pemakaian nyata.`}
          action={{ href: "/admin/sparepart", label: "Kelola" }}
        >
          <div className="px-6 pb-6">
            {data.stockUsage.length > 0 ? (
              <RankBars
                items={data.stockUsage}
                formatValue={(value) => `${value} unit`}
                tone="var(--blk-warning)"
                ariaLabel={`Pemakaian sparepart terbanyak pada ${period.label}`}
              />
            ) : (
              <ChartEmpty>
                Belum ada pemakaian sparepart di rentang ini.
              </ChartEmpty>
            )}
          </div>
        </Panel>

        <Panel
          title="Konversi booking"
          description={`Booking yang menjadi order dibagi total booking per metode pada ${period.label}. Booking batal tidak dihitung.`}
        >
          <div className="px-6 pb-6">
            {data.conversion.length > 0 ? (
              <RankBars
                items={data.conversion}
                formatValue={(value) => `${value}%`}
                ariaLabel={`Persen booking menjadi order per metode pada ${period.label}`}
              />
            ) : (
              <ChartEmpty>
                Belum ada booking di rentang ini.
              </ChartEmpty>
            )}
          </div>
        </Panel>
      </Section>

      <Section
        title="Kondisi sekarang"
        description="Snapshot hari ini, tidak mengikuti periode di atas."
      >
        <Panel
          title="Sebaran status order"
          description="Order yang masih berjalan, dihitung dari status saat ini."
          action={{ href: "/admin/order", label: "Kelola" }}
        >
          <div className="px-6 pb-6">
            {data.statusBreakdown.length > 0 ? (
              <Donut
                segments={data.statusBreakdown}
                format="number"
                centerLabel="order aktif"
                centerValue={data.activeOrders}
              />
            ) : (
              <ChartEmpty>Tidak ada order aktif.</ChartEmpty>
            )}
          </div>
        </Panel>

        <Panel
          title="Status booking"
          description="Antrean booking berdasarkan status saat ini."
          action={{ href: "/admin/booking", label: "Kelola" }}
        >
          <div className="px-6 pb-6">
            {data.bookingStatus.length > 0 ? (
              <RankBars
                items={data.bookingStatus}
                formatValue={(value) => `${value} booking`}
                ariaLabel="Jumlah booking per status"
              />
            ) : (
              <ChartEmpty>Belum ada booking.</ChartEmpty>
            )}
          </div>
        </Panel>

        <Panel
          title="Beban teknisi"
          description={
            isTechnician
              ? "Order aktif yang ditugaskan ke kamu."
              : "Jumlah order aktif per teknisi. Pindahkan order ke teknisi yang kosong."
          }
        >
          <div className="px-6 pb-6">
            {data.technicianLoad.length > 0 ? (
              <RankBars
                items={data.technicianLoad}
                formatValue={(value) => `${value} order`}
                ariaLabel="Jumlah order aktif per teknisi"
              />
            ) : (
              <ChartEmpty>Belum ada order aktif yang ditugaskan.</ChartEmpty>
            )}
          </div>
        </Panel>

        <Panel
          title="Funnel tahap servis (90 hari terakhir)"
          description="Median jam per tahap. Tahap paling lama adalah tempat perbaikan paling menguntungkan."
        >
          <div className="px-6 pb-6">
            {data.funnel.length > 0 ? (
              <RankBars
                items={data.funnel}
                formatValue={(value) => `${value} jam`}
                ariaLabel="Median jam per tahap servis, 90 hari terakhir"
              />
            ) : (
              <ChartEmpty>
                Sampel transisi belum cukup (butuh minimal 5 order).
              </ChartEmpty>
            )}
          </div>
        </Panel>
      </Section>

      {ownerFinance ? (
        <Section
          title="Uang dan stok"
          description="Piutang berjalan dan posisi uang saat ini."
        >
          <Panel
            title="Aging piutang"
            description="Sisa tagihan invoice terkirim menurut umur sejak terbit: 0-7, 8-14, 15-30, dan di atas 30 hari. Mulai penagihan dari bucket tertua."
            action={{ href: "/admin/invoice", label: "Invoice" }}
            className="@4xl/main:col-span-2"
          >
            <div className="px-6 pb-6">
              {ownerFinance.aging.some((bucket) => bucket.value > 0) ? (
                <RankBars
                  items={ownerFinance.aging}
                  formatValue={(value) => formatRupiah(value)}
                  tone="var(--blk-warning)"
                  ariaLabel="Sisa piutang per umur invoice"
                />
              ) : (
                <ChartEmpty>Tidak ada piutang berjalan.</ChartEmpty>
              )}
            </div>
          </Panel>
        </Section>
      ) : null}

      <Section
        title="Daftar terbaru"
        description={
          access.invoices
            ? "Order, invoice, dan stok yang perlu dilihat hari ini."
            : "Order dan stok yang perlu dilihat hari ini."
        }
        defaultOpen
      >
        <Panel
          title="Order terbaru"
          action={{ href: "/admin/order", label: "Semua" }}
          className="@4xl/main:col-span-2"
        >
          {data.recentOrders.length === 0 ? (
            <div className="px-6 pb-6">
              <EmptyState
                title="Belum ada order"
                description="Buat order pertama dari menu Order Servis."
              />
            </div>
          ) : (
            <ul>
              {data.recentOrders.map((order) => (
                <li
                  key={order.id}
                  className="border-t border-[color:var(--bjork-border)]"
                >
                  <Link
                    href={`/admin/order/${order.id}`}
                    className={cn(
                      "flex items-center justify-between gap-3 px-6 py-2.5 transition-colors hover:bg-[var(--bjork-surface-hover)]",
                      linkRing,
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium">
                        {order.customer?.full_name ?? "—"}
                      </span>
                      <span className="block truncate font-mono text-[11px] text-[color:var(--bjork-text-muted)]">
                        {order.ticket_number} ·{" "}
                        {order.device
                          ? `${order.device.brand} ${order.device.model}`
                          : "—"}
                      </span>
                    </span>
                    <ServiceStatusBadge status={order.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Stok menipis"
          description="Stok aktif yang menyentuh batas minimum."
          action={{ href: "/admin/sparepart", label: "Kelola" }}
        >
          <div className="px-6 pb-6">
            {data.lowStock.length === 0 ? (
              <p className="rounded-[10px] border border-[var(--blk-success)]/30 bg-[var(--blk-success-soft)] px-3 py-2 text-[13px] text-[color:var(--blk-success)]">
                Semua stok sparepart masih di atas batas minimum.
              </p>
            ) : (
              <ul className="space-y-2">
                {data.lowStock.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-[10px] border border-[color:var(--bjork-border)] px-3 py-2"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Package
                        aria-hidden="true"
                        className="size-4 shrink-0 text-[color:var(--blk-warning)]"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px]">
                          {item.name}
                        </span>
                        <span className="font-mono text-[11px] text-[color:var(--bjork-text-muted)]">
                          {item.sku}
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-[12px]">
                      <span className="block font-semibold text-[color:var(--blk-error)]">
                        {item.stock_quantity} tersisa
                      </span>
                      <span className="text-[color:var(--bjork-text-muted)]">
                        min. {item.min_stock}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>

        {access.invoices ? (
          <Panel
            title="Invoice terbaru"
            action={{ href: "/admin/invoice", label: "Lihat" }}
          >
            {data.recentInvoices.length === 0 ? (
              <p className="border-t border-[color:var(--bjork-border)] px-4 py-5 text-[13px] text-[color:var(--bjork-text-muted)]">
                Belum ada invoice.
              </p>
            ) : (
              <ul>
                {data.recentInvoices.map((invoice) => (
                  <li
                    key={invoice.id}
                    className="border-t border-[color:var(--bjork-border)]"
                  >
                    <Link
                      href={`/admin/invoice/${invoice.id}`}
                      className={cn(
                        "flex items-start justify-between gap-3 px-6 py-2.5 transition-colors hover:bg-[var(--bjork-surface-hover)]",
                        linkRing,
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-mono text-[12px] text-[color:var(--blk-accent-ink)]">
                          {invoice.invoice_number}
                        </span>
                        <span className="text-[11px] text-[color:var(--bjork-text-muted)]">
                          {formatDateTime(invoice.issued_at)}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-[13px] font-semibold tabular-nums">
                          {formatRupiah(invoice.total_amount)}
                        </span>
                        <InvoiceStatusBadge status={invoice.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ) : null}
      </Section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Metric
          label="Sedang dikerjakan"
          value={data.inProgress}
          hint="Order di meja teknisi"
          href="/admin/order"
          icon={<Activity aria-hidden="true" />}
          iconClass="bg-white/[0.06] text-zinc-400"
        />
        <Metric
          label="Testimoni menunggu"
          value={data.pendingTestimonials}
          hint="Belum dimoderasi"
          href="/admin/testimoni"
          icon={<MessageSquareQuote aria-hidden="true" />}
          iconClass="bg-white/[0.06] text-zinc-400"
        />
        <Metric
          label="Total order aktif"
          value={data.activeOrders}
          hint="Masuk sampai menunggu sparepart"
          href="/admin/order"
          icon={<Package aria-hidden="true" />}
          iconClass="bg-white/[0.06] text-zinc-400"
        />
      </div>
    </>
  );
}
