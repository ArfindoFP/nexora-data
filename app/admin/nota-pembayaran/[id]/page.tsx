import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";

import { buttonGhost } from "@/components/admin/form-controls";
import { NotaPaper, NotaRow } from "@/components/admin/nota-paper";
import {
  deviceTypeLabels,
  formatDate,
  formatDateTime,
  formatRupiah,
  paymentMethodLabels,
} from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import type {
  DeviceType,
  InvoiceDetail,
} from "@/lib/admin/types";
import { site, qrTrackingUrl } from "@/lib/site";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instant = false;

type Context = { params: Promise<{ id: string }> };

type NotaWarranty = {
  duration_days: number;
  starts_at: string;
  expires_at: string;
  terms: string | null;
};

type NotaInvoice = InvoiceDetail & {
  order:
    | {
        ticket_number: string;
        customer: { full_name: string; phone: string | null } | null;
        device: {
          device_type: DeviceType;
          brand: string;
          model: string;
          serial_number: string | null;
        } | null;
      }
    | null;
};

/** Judul dipakai browser sebagai nama berkas saat disimpan ke PDF. */
export async function generateMetadata({ params }: Context): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("invoices")
    .select("invoice_number")
    .eq("id", id)
    .maybeSingle();

  return {
    title: data ? `Nota ${data.invoice_number as string}` : "Nota Pembayaran",
  };
}

export default async function PaymentReceiptPage({ params }: Context) {
  const { id } = await params;
  await requireStaffPage("invoices");
  const supabase = await createSupabaseServerClient();

  const { data } = await supabase
    .from("invoices")
    .select(
      "*, invoice_items(*), payments(*), order:service_orders(ticket_number, customer:customers(full_name, phone), device:devices(device_type, brand, model, serial_number))",
    )
    .eq("id", id)
    .maybeSingle();

  // RLS menyembunyikan invoice di luar izin staf, jadi hasilnya null.
  if (!data) notFound();

  const invoice = data as NotaInvoice;
  const order = invoice.order;
  const remaining = invoice.total_amount - invoice.paid_amount;
  const [warrantyResult, qrSvg] = await Promise.all([
    supabase
      .from("service_warranties")
      .select("duration_days, starts_at, expires_at, terms")
      .eq("order_id", invoice.order_id)
      .maybeSingle(),
    order
      ? QRCode.toString(qrTrackingUrl(order.ticket_number), {
          type: "svg",
          margin: 0,
          width: 200,
          errorCorrectionLevel: "L",
        })
      : Promise.resolve(null),
  ]);
  const warranty = warrantyResult.data as NotaWarranty | null;

  return (
    <div className="min-h-screen bg-paper py-6 print:min-h-0 print:bg-white print:py-0">
      <NotaPaper
        back={
          <Link href={`/admin/invoice/${invoice.id}`} className={buttonGhost}>
            Kembali ke invoice
          </Link>
        }
      >
        <article className="rounded-lg bg-white px-3 py-4 text-[10px] leading-[1.45] text-black [overflow-wrap:anywhere] group-data-[paper=a5]:text-[11px] print:rounded-none print:px-0 print:py-0">
          <header className="break-inside-avoid border-b border-black pb-2 text-center">
            <h1 className="text-[13px] font-bold tracking-[0.08em] uppercase">
              {site.name}
            </h1>
            <div className="mt-0.5 group-data-[paper=a5]:hidden">
              <p>{site.address.line1}</p>
              <p>
                {site.address.city} {site.address.postal}
              </p>
              <p>Telp/WA {site.phone.display}</p>
              <p className="mt-0.5 text-[9px]">
                {site.hours.days} {site.hours.open}–{site.hours.close}
              </p>
            </div>
            <p className="mt-0.5 hidden whitespace-nowrap group-data-[paper=a5]:block">
              {`${site.address.line1}, ${site.address.city} ${site.address.postal} · Telp/WA ${site.phone.display} · ${site.hours.days} ${site.hours.open}–${site.hours.close}`}
            </p>
          </header>

          <div className="mt-3 break-inside-avoid">
            <p className="text-center text-[11px] font-semibold tracking-[0.18em] uppercase group-data-[paper=a5]:text-[12px]">
              Nota Pembayaran
            </p>
            <p className="mt-1 text-center font-mono text-[13px] font-bold tracking-[0.06em]">
              {invoice.invoice_number}
            </p>
            {order ? (
              <p className="mt-0.5 text-center font-mono text-[10px]">
                Order {order.ticket_number}
              </p>
            ) : null}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-x-4 gap-y-3 group-data-[paper=a5]:mt-5 group-data-[paper=a5]:grid-cols-2">
            <div className="min-w-0 space-y-3">
              <dl className="space-y-1 break-inside-avoid">
                <NotaRow
                  label="Tanggal"
                  value={formatDateTime(invoice.issued_at)}
                />
                <NotaRow
                  label="Pelanggan"
                  value={order?.customer?.full_name ?? "—"}
                />
                <NotaRow
                  label="WhatsApp"
                  value={order?.customer?.phone ?? "—"}
                />
                <NotaRow
                  label="Perangkat"
                  value={
                    order?.device
                      ? `${deviceTypeLabels[order.device.device_type]} · ${order.device.brand} ${order.device.model}`
                      : "—"
                  }
                />
                <NotaRow
                  label="Serial"
                  value={order?.device?.serial_number ?? "—"}
                />
              </dl>

              <section className="border-t border-dashed border-black pt-2">
                <h2 className="text-[10px] font-semibold tracking-[0.12em] uppercase">
                  Rincian
                </h2>
                <table className="mt-1 w-full">
                  <thead>
                    <tr className="border-b border-black text-left">
                      <th className="w-[8mm] py-0.5 font-semibold">Qty</th>
                      <th className="py-0.5 font-semibold">Deskripsi</th>
                      <th className="py-0.5 text-right font-semibold">Harga</th>
                      <th className="py-0.5 text-right font-semibold">Jumlah</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.invoice_items.map((item) => (
                      <tr
                        key={item.id}
                        className="break-inside-avoid align-top"
                      >
                        <td className="py-0.5">{item.quantity}</td>
                        <td className="py-0.5 pr-1">{item.description}</td>
                        <td className="whitespace-nowrap py-0.5 text-right">
                          {formatRupiah(item.unit_price)}
                        </td>
                        <td className="whitespace-nowrap py-0.5 text-right">
                          {formatRupiah(item.line_total)}
                        </td>
                      </tr>
                    ))}
                    {invoice.invoice_items.length === 0 ? (
                      <tr>
                        <td colSpan={4}>Belum ada item.</td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </section>

              <section className="break-inside-avoid space-y-0.5 border-t border-dashed border-black pt-2">
                <div className="flex justify-between gap-2">
                  <span>Subtotal</span>
                  <span>{formatRupiah(invoice.subtotal)}</span>
                </div>
                {invoice.discount_amount > 0 ? (
                  <div className="flex justify-between gap-2">
                    <span>
                      Diskon (
                      {invoice.subtotal > 0
                        ? Math.round(
                            (invoice.discount_amount / invoice.subtotal) * 100,
                          )
                        : 0}
                      %)
                    </span>
                    <span>-{formatRupiah(invoice.discount_amount)}</span>
                  </div>
                ) : null}
                {invoice.referral_code ? (
                  <div className="flex justify-between gap-2">
                    <span>Referral</span>
                    <span>{invoice.referral_code}</span>
                  </div>
                ) : null}
                {invoice.pph21_enabled ? (
                  <div className="flex justify-between gap-2">
                    <span>PPh Pasal 21 (2,5%)</span>
                    <span>-{formatRupiah(invoice.pph21_amount)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between gap-2 border-t border-black pt-1 font-bold">
                  <span>TOTAL TAGIHAN</span>
                  <span>{formatRupiah(invoice.total_amount)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Dibayar</span>
                  <span>{formatRupiah(invoice.paid_amount)}</span>
                </div>
                <div className="flex justify-between gap-2 font-bold">
                  <span>Sisa</span>
                  <span>{formatRupiah(Math.max(remaining, 0))}</span>
                </div>
              </section>
            </div>

            <div className="min-w-0 space-y-3">
              {invoice.payments.length > 0 ? (
                <section className="border-t border-dashed border-black pt-2">
                  <h2 className="text-[10px] font-semibold tracking-[0.12em] uppercase">
                    Pembayaran
                  </h2>
                  <ul className="mt-1 space-y-0.5">
                    {invoice.payments.map((payment) => (
                      <li
                        key={payment.id}
                        className="break-inside-avoid flex justify-between gap-2"
                      >
                        <span>
                          {formatDateTime(payment.paid_at)} ·{" "}
                          {paymentMethodLabels[payment.method]}
                        </span>
                        <span>{formatRupiah(payment.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {warranty ? (
                <section className="border-t border-dashed border-black pt-2">
                  <h2 className="text-[10px] font-semibold tracking-[0.12em] uppercase">
                    Garansi
                  </h2>
                  <div className="mt-1 space-y-0.5">
                    <p>Durasi: {warranty.duration_days} hari</p>
                    <p>
                      Berlaku: {formatDate(warranty.starts_at)} –{" "}
                      {formatDate(warranty.expires_at)}
                    </p>
                    {warranty.terms?.trim() ? (
                      <p className="whitespace-pre-line text-[9px] leading-snug">
                        Syarat: {warranty.terms.trim()}
                      </p>
                    ) : null}
                  </div>
                </section>
              ) : null}

              {invoice.notes ? (
                <section className="border-t border-dashed border-black pt-2">
                  <h2 className="text-[10px] font-semibold tracking-[0.12em] uppercase">
                    Catatan
                  </h2>
                  <p className="mt-1 whitespace-pre-line">{invoice.notes}</p>
                </section>
              ) : null}

              {qrSvg ? (
                <div className="break-inside-avoid text-center">
                  <div
                    className="mx-auto size-[22mm] [&>svg]:size-full [&>svg]:[shape-rendering:crispEdges] group-data-[paper=a5]:size-[44mm]"
                    // SVG dibuat library dari data internal, bukan input pengguna.
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                  />
                  <p className="mt-1 text-[9px]">
                    Scan untuk cek status servis
                  </p>
                </div>
              ) : null}

              {invoice.pph21_enabled ? (
                <p className="text-[9px]">
                  PPh Pasal 21 (2,5%) dipotong oleh pihak pembayar dan disetor
                  atas nama {site.name}.
                </p>
              ) : null}

              <div className="break-inside-avoid grid grid-cols-2 gap-3 text-center">
                <div>
                  <p>Pelanggan</p>
                  <div className="h-12" />
                </div>
                <div>
                  <p>Petugas</p>
                  <div className="h-12" />
                </div>
              </div>

              <div className="break-inside-avoid text-right">
                <p>Hormat kami,</p>
                <p className="font-semibold">{site.name}</p>
              </div>
            </div>
          </div>
        </article>
      </NotaPaper>
    </div>
  );
}
