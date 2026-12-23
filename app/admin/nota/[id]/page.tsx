import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";

import { buttonGhost } from "@/components/admin/form-controls";
import { NotaPaper, NotaRow } from "@/components/admin/nota-paper";
import {
  deviceTypeLabels,
  formatDateTime,
} from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import type { Order } from "@/lib/admin/types";
import { site, qrTrackingUrl } from "@/lib/site";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instant = false;

type Context = { params: Promise<{ id: string }> };

/** Judul dipakai browser sebagai nama berkas saat disimpan ke PDF. */
export async function generateMetadata({ params }: Context): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("service_orders")
    .select("ticket_number")
    .eq("id", id)
    .maybeSingle();

  return {
    title: data ? `Nota ${data.ticket_number as string}` : "Nota Penerimaan",
  };
}

export default async function ReceiptPage({ params }: Context) {
  const { id } = await params;
  await requireStaffPage("orders");
  const supabase = await createSupabaseServerClient();

  const { data } = await supabase
    .from("service_orders")
    .select("*, customer:customers(*), device:devices(*)")
    .eq("id", id)
    .maybeSingle();

  // Teknisi lain tidak melihat order ini karena RLS, jadi hasilnya null.
  if (!data) notFound();

  const order = data as Order;
  const equipment = order.equipment ?? [];
  const qrSvg = await QRCode.toString(
    qrTrackingUrl(order.ticket_number),
    { type: "svg", margin: 0, width: 200, errorCorrectionLevel: "L" },
  );

  return (
    <div className="min-h-screen bg-paper py-6 print:min-h-0 print:bg-white print:py-0">
      <NotaPaper
        back={
          <Link href={`/admin/order/${order.id}`} className={buttonGhost}>
            Kembali ke order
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
              Nota Penerimaan
            </p>
            <p className="mt-1 text-center font-mono text-[13px] font-bold tracking-[0.06em]">
              {order.ticket_number}
            </p>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-x-4 gap-y-3 group-data-[paper=a5]:mt-5 group-data-[paper=a5]:grid-cols-2">
            <div className="order-1 min-w-0 space-y-3">
              <dl className="space-y-1 break-inside-avoid">
                <NotaRow
                  label="Tanggal masuk"
                  value={formatDateTime(order.created_at)}
                />
                <NotaRow
                  label="Pelanggan"
                  value={order.customer?.full_name ?? "—"}
                />
                <NotaRow label="WhatsApp" value={order.customer?.phone ?? "—"} />
                <NotaRow
                  label="Perangkat"
                  value={
                    order.device
                      ? `${deviceTypeLabels[order.device.device_type]} · ${order.device.brand} ${order.device.model}`
                      : "—"
                  }
                />
                <NotaRow
                  label="Serial"
                  value={order.device?.serial_number ?? "—"}
                />
              </dl>

              <section className="break-inside-avoid border-t border-dashed border-black pt-2">
                <h2 className="text-[10px] font-semibold tracking-[0.12em] uppercase">
                  Kelengkapan unit
                </h2>
                {equipment.length === 0 ? (
                  <p className="mt-1">Tidak dicatat.</p>
                ) : (
                  <ul className="mt-1 space-y-0.5">
                    {equipment.map((item) => (
                      <li key={item.label}>✓ {item.label}</li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="border-t border-dashed border-black pt-2">
                <h2 className="text-[10px] font-semibold tracking-[0.12em] uppercase">
                  Keluhan
                </h2>
                <p className="mt-1 whitespace-pre-line">{order.complaint}</p>
              </section>
            </div>

            <div className="order-3 min-w-0 space-y-3 group-data-[paper=a5]:order-2">
              <div className="break-inside-avoid text-center">
                <div
                  className="mx-auto size-[22mm] [&>svg]:size-full [&>svg]:[shape-rendering:crispEdges] group-data-[paper=a5]:size-[44mm]"
                  // SVG dibuat library dari data internal, bukan input pengguna.
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
                <p className="mt-1 text-[9px]">Scan untuk cek status servis</p>
              </div>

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
            </div>

            <section className="order-2 break-inside-avoid border-t border-dashed border-black pt-2 group-data-[paper=a5]:order-3 group-data-[paper=a5]:col-span-2 group-data-[paper=a5]:pt-1 group-data-[paper=a5]:text-[9px] group-data-[paper=a5]:leading-snug">
              <p>
                <span className="hidden group-data-[paper=a5]:inline">* </span>
                Diagnosa gratis. Biaya perbaikan disepakati lebih dulu sebelum
                pengerjaan.
              </p>
              <p className="mt-1 group-data-[paper=a5]:mt-0.5">
                Garansi mengikuti kesepakatan saat unit diserahkan. Simpan nota
                ini untuk klaim garansi.
              </p>
              <p className="mt-1 group-data-[paper=a5]:mt-0.5">
                Pengambilan unit pada jam operasional.
              </p>
            </section>
          </div>
        </article>
      </NotaPaper>
    </div>
  );
}

