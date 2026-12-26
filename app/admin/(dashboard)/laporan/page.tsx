import {
  buttonGhost,
  buttonPrimary,
  inputClass,
} from "@/components/admin/form-controls";
import {
  Card,
  EmptyState,
  InvoiceStatusBadge,
  PageHeader,
  StatStrip,
} from "@/components/admin/ui";
import { formatRupiah } from "@/lib/admin/format";
import { requireOwnerPage } from "@/lib/admin/guard";
import {
  isMonthKey,
  jakartaDateKey,
  jakartaMonthKey,
  recentMonths,
} from "@/lib/admin/report";
import { loadMonthlyReport } from "@/lib/admin/report-data";

export const instant = false;

export const metadata = { title: "Laporan" };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ bulan?: string }>;
}) {
  await requireOwnerPage();

  const now = new Date();
  const params = await searchParams;
  const month =
    params.bulan && isMonthKey(params.bulan)
      ? params.bulan
      : jakartaMonthKey(now);
  const months = recentMonths(12, now);

  const report = await loadMonthlyReport(month);

  return (
    <>
      <PageHeader
        eyebrow="Khusus owner"
        title="Laporan"
        description="Rekap omzet, laba kotor, dan performa teknisi per bulan. Ekspor CSV bisa dibuka di Excel atau Google Sheets."
      />

      <form method="get" className="mb-5 flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--bjork-text-muted)]">
          Bulan
          <select name="bulan" defaultValue={month} className={inputClass}>
            {months.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={buttonPrimary}>
          Tampilkan
        </button>
        <a
          href={`/api/admin/reports/export?bulan=${month}`}
          className={buttonGhost}
        >
          Unduh CSV
        </a>
      </form>

      {"error" in report ? (
        <p
          role="alert"
          className="rounded-lg border border-[var(--blk-error)]/35 bg-[var(--blk-error-soft)] px-4 py-3 text-sm text-[color:var(--blk-error)]"
        >
          Gagal memuat laporan: {report.error}
        </p>
      ) : (
        <div className="space-y-5">
          <StatStrip
            items={[
              {
                label: "Omzet invoice",
                value: formatRupiah(report.data.invoiced),
                hint: `${report.data.lines.length} invoice terbit`,
              },
              {
                label: "Kas diterima",
                value: formatRupiah(report.data.collected),
                hint: "Pembayaran masuk bulan ini",
              },
              {
                label: "Laba kotor",
                value: formatRupiah(report.data.grossProfit),
                hint:
                  report.data.uncosted > 0
                    ? `${report.data.uncosted} invoice tanpa modal`
                    : `Modal ${formatRupiah(report.data.cogs)}`,
                tone: "success",
              },
              {
                label: "Order selesai",
                value: report.data.technicians.reduce(
                  (total, item) => total + item.orders,
                  0,
                ),
                hint: "Ditugaskan ke teknisi",
                tone: "accent",
              },
            ]}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Card className="border-l-4 border-l-electric p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--bjork-text-muted)]">
                Kinerja Jasa (Tenaga Teknisi)
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[color:var(--bjork-text)]">
                {formatRupiah(report.data.serviceRevenue)}
              </p>
              <p className="mt-1 text-xs text-[color:var(--bjork-text-muted)]">
                Margin 100% · Laba {formatRupiah(report.data.serviceProfit)}
              </p>
            </Card>

            <Card className="border-l-4 border-l-[color:var(--blk-success)] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--bjork-text-muted)]">
                Kinerja Sparepart (Suku Cadang)
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[color:var(--bjork-text)]">
                {formatRupiah(report.data.sparepartRevenue)}
              </p>
              <p className="mt-1 text-xs text-[color:var(--bjork-text-muted)]">
                Laba {formatRupiah(report.data.sparepartProfit)} · Modal {formatRupiah(report.data.cogs)}
              </p>
            </Card>
          </div>

          {report.data.lines.length === 0 ? (
            <Card>
              <EmptyState
                title="Belum ada invoice terbit"
                description="Invoice berstatus terkirim atau lunas pada bulan ini akan muncul di sini."
              />
            </Card>
          ) : (
            <Card className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-[11px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-muted)]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Invoice</th>
                      <th className="px-4 py-3 font-semibold">Tiket</th>
                      <th className="px-4 py-3 font-semibold">Pelanggan</th>
                      <th className="px-4 py-3 font-semibold">Teknisi</th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Omzet
                      </th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Modal
                      </th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Laba kotor
                      </th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.data.lines.map((line) => (
                      <tr
                        key={line.invoiceNumber}
                        className="border-t border-[color:var(--bjork-border)]"
                      >
                        <td className="whitespace-nowrap px-4 py-3">
                          <p className="font-mono text-xs text-[color:var(--bjork-text)]">
                            {line.invoiceNumber}
                          </p>
                          <p className="text-[11.5px] text-[color:var(--bjork-text-muted)]">
                            {jakartaDateKey(line.issuedAt)}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[color:var(--bjork-text-muted)]">
                          {line.ticketNumber ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-[color:var(--bjork-text)]">
                          {line.customerName ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-[color:var(--bjork-text-muted)]">
                          {line.technicianName ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                          <p>{formatRupiah(line.totalAmount)}</p>
                          <p className="text-[10.5px] text-[color:var(--bjork-text-muted)]">
                            Jasa {formatRupiah(line.serviceRevenue)} · Part {formatRupiah(line.sparepartRevenue)}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-[color:var(--bjork-text-muted)]">
                          {line.cost === null ? "—" : formatRupiah(line.cost)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                          <p>{line.profit === null ? "—" : formatRupiah(line.profit)}</p>
                          <p className="text-[10.5px] text-[color:var(--bjork-text-muted)]">
                            Jasa {formatRupiah(line.serviceProfit)} · Part {line.sparepartProfit === null ? "—" : formatRupiah(line.sparepartProfit)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <InvoiceStatusBadge status={line.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card>
            <h2 className="font-display text-lg font-bold text-[color:var(--bjork-text)]">
              Performa teknisi
            </h2>
            <p className="mt-1 text-[12.5px] text-[color:var(--bjork-text-muted)]">
              Order yang selesai pada bulan ini, berdasarkan nilai order.
            </p>

            {report.data.technicians.length === 0 ? (
              <p className="mt-4 text-sm text-[color:var(--bjork-text-muted)]">
                Belum ada order selesai yang ditugaskan ke teknisi.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-[11px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-muted)]">
                    <tr>
                      <th className="px-4 py-2 font-semibold">Teknisi</th>
                      <th className="px-4 py-2 text-right font-semibold">
                        Order selesai
                      </th>
                      <th className="px-4 py-2 text-right font-semibold">
                        Nilai order
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.data.technicians.map((item) => (
                      <tr
                        key={item.name}
                        className="border-t border-[color:var(--bjork-border)]"
                      >
                        <td className="px-4 py-2.5">{item.name}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {item.orders}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {formatRupiah(item.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <p className="text-xs text-[color:var(--bjork-text-muted)]">
            Omzet dihitung dari invoice terbit pada bulan itu, sedangkan kas
            diterima dari pembayaran yang masuk — keduanya bisa berbeda bila
            invoice dibayar di bulan lain. Modal sparepart dikunci saat item
            invoice dibuat; invoice lama yang dibuat sebelum pencatatan modal
            tampil “—” dan tidak dihitung dalam laba kotor. Diskon dan PPh 21
            dialokasikan proporsional ke omzet jasa dan sparepart, sehingga
            Omzet Jasa + Omzet Part sama dengan Omzet invoice.
          </p>
        </div>
      )}
    </>
  );
}
