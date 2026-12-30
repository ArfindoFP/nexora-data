import { AreaTrend, BarSeries, Donut } from "@/components/admin/chart-recharts";
import { ChartEmpty } from "@/components/admin/charts";
import { ReportMonthPicker } from "@/components/admin/report-month-picker";
import {
  Card,
  EmptyState,
  InvoiceStatusBadge,
  PageHeader,
  StatStrip,
} from "@/components/admin/ui";
import {
  cancellationReasonLabels,
  formatRupiah,
  serviceStatusLabels,
} from "@/lib/admin/format";
import { requireOwnerPage } from "@/lib/admin/guard";
import {
  jakartaDateKey,
  jakartaMonthKey,
  reportYearOptions,
  resolveReportMonth,
} from "@/lib/admin/report";
import {
  dailyRevenueProfit,
  invoicedVsCollected,
  serviceSparepartMix,
  technicianValueBars,
} from "@/lib/admin/report-charts";
import {
  loadCancellationReport,
  loadCancellationTrend,
} from "@/lib/admin/report-cancellations";
import { loadMonthlyReport, loadReportYears } from "@/lib/admin/report-data";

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
  const month = resolveReportMonth(params.bulan, now);
  const currentMonth = jakartaMonthKey(now);
  const [report, dataYears, cancellationReport, cancellationTrend] =
    await Promise.all([
      loadMonthlyReport(month),
      loadReportYears(),
      loadCancellationReport(month),
      loadCancellationTrend(),
    ]);
  const years = reportYearOptions(
    [...dataYears, Number(month.slice(0, 4))],
    now,
  );

  const header = (
    <PageHeader
      eyebrow="Khusus owner"
      title="Laporan"
      description="Rekap omzet, laba kotor, dan performa teknisi per bulan. Ekspor CSV bisa dibuka di Excel atau Google Sheets."
    />
  );
  const picker = (
    <ReportMonthPicker
      key={month}
      month={month}
      years={years}
      maxMonth={currentMonth}
    />
  );

  if ("error" in report) {
    return (
      <>
        {header}
        {picker}
        <p
          role="alert"
          className="rounded-lg border border-[var(--blk-error)]/35 bg-[var(--blk-error-soft)] px-4 py-3 text-sm text-[color:var(--blk-error)]"
        >
          Gagal memuat laporan: {report.error}
        </p>
      </>
    );
  }

  const daily = dailyRevenueProfit(report.data.lines, month, now);
  const revenuePoints = daily.map((point) => ({
    label: point.label,
    value: point.revenue,
  }));
  const profitPoints = daily.map((point) => ({
    label: point.label,
    value: point.profit,
  }));
  const mix = serviceSparepartMix(report.data);
  const cash = invoicedVsCollected(report.data);
  const technicianBars = technicianValueBars(report.data.technicians);
  const hasDaily = daily.some(
    (point) => point.revenue !== 0 || point.profit !== 0,
  );
  const hasMix = mix.some((point) => point.value > 0);
  const hasCash = cash.some((point) => point.value > 0);

  return (
    <>
      {header}
      {picker}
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

          <div className="grid gap-3 md:grid-cols-2">
            <Card className="md:col-span-2">
              <h2 className="font-display text-[15px] font-bold text-[color:var(--bjork-text)]">
                Omzet dan laba kotor harian
              </h2>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[color:var(--bjork-text-muted)]">
                Omzet invoice dibanding laba kotor dari modal yang tercatat.
                Bulan berjalan berhenti di hari ini.
              </p>
              {hasDaily ? (
                <div className="mt-4">
                  <AreaTrend
                    points={revenuePoints}
                    secondary={profitPoints}
                    format="currency"
                    primaryName="Omzet"
                    secondaryName="Laba kotor"
                    height={220}
                    ariaLabel="Omzet dan laba kotor harian"
                  />
                </div>
              ) : (
                <div className="mt-4">
                  <ChartEmpty>
                    Belum ada omzet atau laba pada bulan ini.
                  </ChartEmpty>
                </div>
              )}
              {report.data.uncosted > 0 ? (
                <p className="mt-3 text-[11px] text-[color:var(--blk-warning)]">
                  {report.data.uncosted} invoice belum punya data modal; laba
                  kotor hanya menghitung invoice yang modalnya tercatat.
                </p>
              ) : null}
            </Card>

            <Card>
              <h2 className="font-display text-[15px] font-bold text-[color:var(--bjork-text)]">
                Komposisi omzet
              </h2>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[color:var(--bjork-text-muted)]">
                Porsi pendapatan jasa dan sparepart setelah diskon dan PPh 21.
              </p>
              <div className="mt-4">
                {hasMix ? (
                  <Donut
                    segments={mix}
                    format="currency"
                    centerLabel="omzet"
                  />
                ) : (
                  <ChartEmpty>
                    Belum ada omzet pada bulan ini.
                  </ChartEmpty>
                )}
              </div>
            </Card>

            <Card>
              <h2 className="font-display text-[15px] font-bold text-[color:var(--bjork-text)]">
                Omzet invoice vs kas diterima
              </h2>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[color:var(--bjork-text-muted)]">
                Omzet dihitung saat invoice terbit; kas diterima saat
                pembayaran masuk.
              </p>
              <div className="mt-4">
                {hasCash ? (
                  <BarSeries
                    points={cash}
                    format="currency"
                    height={200}
                    ariaLabel="Omzet invoice dan kas diterima"
                  />
                ) : (
                  <ChartEmpty>
                    Belum ada omzet atau pembayaran pada bulan ini.
                  </ChartEmpty>
                )}
              </div>
            </Card>

            <Card className="md:col-span-2">
              <h2 className="font-display text-[15px] font-bold text-[color:var(--bjork-text)]">
                Nilai order selesai per teknisi
              </h2>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[color:var(--bjork-text-muted)]">
                Total nilai order yang selesai pada bulan ini menurut teknisi
                yang ditugaskan.
              </p>
              <div className="mt-4">
                {technicianBars.length > 0 ? (
                  <BarSeries
                    points={technicianBars}
                    format="currency"
                    height={220}
                    ariaLabel="Nilai order selesai per teknisi"
                  />
                ) : (
                  <ChartEmpty>
                    Belum ada order selesai yang ditugaskan ke teknisi.
                  </ChartEmpty>
                )}
              </div>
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
            tampil &ldquo;&mdash;&rdquo; dan tidak dihitung dalam laba kotor. Diskon dan PPh 21
            dialokasikan proporsional ke omzet jasa dan sparepart, sehingga
            Omzet Jasa + Omzet Part sama dengan Omzet invoice.
          </p>

          {/* Bagian Pembatalan Order */}
          <div className="mt-6">
            <h2 className="mb-4 text-lg font-semibold text-[color:var(--bjork-text)]">
              Pembatalan order
            </h2>
            {!cancellationReport.ok ? (
              <EmptyState
                title="Gagal memuat data pembatalan"
                description={cancellationReport.error}
              />
            ) : cancellationReport.data.total === 0 ? (
              <EmptyState
                title="Tidak ada order batal"
                description={`Tidak ada order yang dibatalkan pada ${month}.`}
              />
            ) : (
              <>
                <StatStrip
                  items={[
                    {
                      label: "Order batal",
                      value: String(cancellationReport.data.total),
                      tone: "danger",
                    },
                    {
                      label: "Porsi dari total order",
                      value:
                        cancellationReport.data.totalOrders > 0
                          ? `${((cancellationReport.data.total / cancellationReport.data.totalOrders) * 100).toFixed(1)}%`
                          : "—",
                      tone: "danger",
                    },
                  ]}
                />

                {cancellationReport.data.untracked > 0 ? (
                  <p className="mt-3 text-xs text-[color:var(--bjork-warning)]">
                    {cancellationReport.data.untracked} order batal di bulan ini
                    tidak memiliki alasan terstruktur karena dibatalkan sebelum
                    sistem tracking alasan aktif (Desember 2026).
                  </p>
                ) : null}

                {cancellationTrend.ok && cancellationTrend.data.length > 0 ? (
                  <div className="mt-4">
                    <h3 className="text-sm font-medium text-[color:var(--bjork-text)]">
                      Tren 12 bulan terakhir
                    </h3>
                    <AreaTrend
                      points={cancellationTrend.data.map((point) => ({
                        label: point.month,
                        value: point.count,
                      }))}
                      primaryName="Order batal"
                      tone="var(--blk-error)"
                    />
                  </div>
                ) : null}

                <div className="mt-6 grid gap-4 md:grid-cols-2">
                  {cancellationReport.data.byReason.length > 0 ? (
                    <div>
                      <h3 className="mb-2 text-sm font-medium text-[color:var(--bjork-text)]">
                        Alasan pembatalan
                      </h3>
                      {cancellationReport.data.byReason.every(
                        (item) => item.reason === null,
                      ) ? (
                        <ChartEmpty>
                          <p>Semua order batal belum tercatat alasannya</p>
                        </ChartEmpty>
                      ) : (
                        <Donut
                          segments={cancellationReport.data.byReason.map((item) => ({
                            label:
                              item.reason === null
                                ? "Alasan tidak tercatat"
                                : cancellationReasonLabels[item.reason],
                            value: item.count,
                          }))}
                        />
                      )}
                    </div>
                  ) : null}

                  {cancellationReport.data.byStage.length > 0 ? (
                    <div>
                      <h3 className="mb-2 text-sm font-medium text-[color:var(--bjork-text)]">
                        Tahap saat dibatalkan
                      </h3>
                      <BarSeries
                        points={cancellationReport.data.byStage.map((item) => ({
                          label:
                            item.stage === "unknown" || !item.stage
                              ? "Tidak diketahui"
                              : serviceStatusLabels[
                                  item.stage as keyof typeof serviceStatusLabels
                                ] ?? item.stage,
                          value: item.count,
                        }))}
                        tone="var(--blk-error)"
                      />
                    </div>
                  ) : null}
                </div>

                {cancellationReport.data.orders.length > 0 ? (
                  <div className="mt-6">
                    <h3 className="mb-3 text-sm font-medium text-[color:var(--bjork-text)]">
                      Daftar order batal bulan ini
                    </h3>
                    <div className="overflow-x-auto rounded border border-[color:var(--bjork-border)]">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-[color:var(--bjork-border)] bg-[color:var(--bjork-bg-subtle)]">
                            <th className="px-3 py-2 text-left font-medium">
                              Tiket
                            </th>
                            <th className="px-3 py-2 text-left font-medium">
                              Pelanggan
                            </th>
                            <th className="px-3 py-2 text-left font-medium">
                              Teknisi
                            </th>
                            <th className="px-3 py-2 text-left font-medium">
                              Alasan
                            </th>
                            <th className="px-3 py-2 text-left font-medium">
                              Catatan
                            </th>
                            <th className="px-3 py-2 text-left font-medium">
                              Tanggal batal
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {cancellationReport.data.orders.map((order, idx) => (
                            <tr
                              key={idx}
                              className="border-b border-[color:var(--bjork-border)] last:border-b-0"
                            >
                              <td className="px-3 py-2 font-mono text-[color:var(--bjork-text)]">
                                {order.ticketNumber}
                              </td>
                              <td className="px-3 py-2 text-[color:var(--bjork-text)]">
                                {order.customerName ?? "—"}
                              </td>
                              <td className="px-3 py-2 text-[color:var(--bjork-text-muted)]">
                                {order.technicianName ?? "—"}
                              </td>
                              <td className="px-3 py-2 text-[color:var(--bjork-text)]">
                                {order.cancellationReason
                                  ? cancellationReasonLabels[
                                      order.cancellationReason
                                    ]
                                  : "—"}
                              </td>
                              <td className="px-3 py-2 text-[color:var(--bjork-text-muted)]">
                                {order.cancellationNote ?? "—"}
                              </td>
                              <td className="px-3 py-2 text-[color:var(--bjork-text-muted)]">
                                {new Date(
                                  order.cancelledAt,
                                ).toLocaleDateString("id-ID", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
      </div>
    </>
  );
}
