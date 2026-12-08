import Link from "next/link";
import { notFound } from "next/navigation";

import { buttonGhost, buttonPrimary } from "@/components/admin/form-controls";
import {
  Card,
  PageHeader,
  ServiceStatusBadge,
} from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { ATTACHMENT_BUCKET } from "@/lib/admin/attachments";
import {
  deviceTypeLabels,
  formatDateTime,
  formatRupiah,
  serviceStatusLabels,
} from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import { referralIsActive } from "@/lib/admin/referral";
import type {
  InvoiceStatus,
  Order,
  OrderAttachment,
  OrderHistory,
  Referral,
  ReferralOption,
} from "@/lib/admin/types";
import type { WarrantyCard } from "@/lib/admin/whatsapp";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { OrderAttachments } from "./order-attachments";
import { OrderDetailManager } from "./order-detail-manager";

export const instant = false;

export const metadata = { title: "Detail Order" };

type Context = { params: Promise<{ id: string }> };

export default async function OrderDetailPage({ params }: Context) {
  const { id } = await params;
  const session = await requireStaffPage("orders");
  const supabase = await createSupabaseServerClient();

  const { data: orderData } = await supabase
    .from("service_orders")
    .select(
      "*, customer:customers(*), device:devices(*), technician:profiles!assigned_technician_id(full_name), cancel_requester:profiles!cancel_requested_by(full_name), referral:referral_codes(code)",
    )
    .eq("id", id)
    .maybeSingle();

  if (!orderData) notFound();

  const order = orderData as Order;

  const [historyResult, invoiceResult] = await Promise.all([
    supabase
      .from("service_status_history")
      .select("*, staff:profiles(full_name)")
      .eq("order_id", id)
      .order("created_at", { ascending: true })
      .limit(200),
    supabase
      .from("invoices")
      .select("id, invoice_number, status")
      .eq("order_id", id)
      .maybeSingle(),
  ]);

  const history = (historyResult.data ?? []) as OrderHistory[];
  const invoice = invoiceResult.data as {
    id: string;
    invoice_number: string;
    status: InvoiceStatus;
  } | null;

  let warranty: WarrantyCard | null = null;
  if (order.status === "diambil") {
    const warrantyResult = await supabase
      .from("service_warranties")
      .select("duration_days, starts_at, expires_at, terms")
      .eq("order_id", id)
      .maybeSingle();
    warranty = (warrantyResult.data ?? null) as WarrantyCard | null;
  }

  const canAssign = session.role !== "teknisi";
  const canManageOrders = can(session.permissions, "orders", "manage");
  const canUpload =
    canManageOrders &&
    (canAssign || order.assigned_technician_id === session.userId);
  const equipment = order.equipment ?? [];

  // Tabel peta post hanya bisa dibaca service role, jadi status posting diambil
  // di server dan dikirim sebagai prop awal.
  let channelPosted = false;
  if (canAssign) {
    try {
      const { data } = await createSupabaseAdminClient()
        .from("order_channel_posts")
        .select("order_id")
        .eq("order_id", id)
        .maybeSingle();
      channelPosted = Boolean(data);
    } catch (error) {
      console.error("status post channel gagal dibaca:", error);
    }
  }

  const attachmentsResult = await supabase
    .from("service_attachments")
    .select("*")
    .eq("order_id", id)
    .order("created_at", { ascending: true });

  const attachmentRows = (attachmentsResult.data ?? []) as OrderAttachment[];
  if (attachmentsResult.error) {
    console.error("foto order gagal dimuat:", attachmentsResult.error);
  }
  const signedUrls = attachmentRows.length
    ? await supabase.storage
        .from(ATTACHMENT_BUCKET)
        .createSignedUrls(
          attachmentRows.map((row) => row.storage_path),
          3600,
        )
    : null;
  if (signedUrls?.error) {
    console.error("signed URL foto gagal:", signedUrls.error);
  }
  const urlByPath = new Map(
    (signedUrls?.data ?? []).map((entry) => [entry.path, entry.signedUrl]),
  );
  const attachments = attachmentRows.map((row) => ({
    ...row,
    url: urlByPath.get(row.storage_path) ?? null,
  }));
  const beforePhotoCount = attachmentRows.filter(
    (row) => row.kind === "before",
  ).length;

  const technicians = canAssign
    ? ((
        await supabase
          .from("profiles")
          .select("id, full_name")
          .eq("role", "teknisi")
          .eq("is_active", true)
          .order("full_name", { ascending: true })
      ).data ?? [])
    : [];

  const referrals: ReferralOption[] = canAssign
    ? ((
        await supabase
          .from("referral_codes")
          .select(
            "id, code, is_active, starts_at, ends_at, discount_type, discount_value",
          )
          .order("code", { ascending: true })
          .limit(200)
      ).data ?? [])
        .filter((referral) => referralIsActive(referral as Referral))
        .map((referral) => ({
          id: (referral as Referral).id,
          code: (referral as Referral).code,
        }))
    : [];

  return (
    <>
      <PageHeader
        eyebrow="Order servis"
        title={`Order ${order.ticket_number}`}
        description={`Dibuat ${formatDateTime(order.created_at)} · Status saat ini: ${
          serviceStatusLabels[order.status]
        }`}
      >
        <Link href="/admin/order" className={buttonGhost}>
          Kembali
        </Link>
        <Link href={`/admin/nota/${order.id}`} className={buttonGhost}>
          Cetak nota
        </Link>
        {invoice ? (
          <Link href={`/admin/invoice/${invoice.id}`} className={buttonPrimary}>
            Lihat invoice
          </Link>
        ) : null}
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[13.5px] font-semibold">Informasi order</h2>
              <ServiceStatusBadge status={order.status} />
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-soft)]">
                  Pelanggan
                </p>
                <p className="mt-1 text-sm text-[color:var(--bjork-text)]">
                  {order.customer?.full_name ?? "—"}
                </p>
                <p className="text-xs text-[color:var(--bjork-text-muted)]">
                  {order.customer?.phone ?? "—"}
                  {order.customer?.email ? ` · ${order.customer.email}` : ""}
                </p>
                {order.customer?.address ? (
                  <p className="mt-1 text-xs text-[color:var(--bjork-text-muted)]">
                    {order.customer.address}
                  </p>
                ) : null}
              </div>

              <div>
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-soft)]">
                  Perangkat
                </p>
                <p className="mt-1 text-sm text-[color:var(--bjork-text)]">
                  {order.device
                    ? `${order.device.brand} ${order.device.model}`
                    : "—"}
                </p>
                <p className="text-xs text-[color:var(--bjork-text-muted)]">
                  {order.device
                    ? deviceTypeLabels[order.device.device_type]
                    : "—"}
                  {order.device?.serial_number
                    ? ` · SN ${order.device.serial_number}`
                    : ""}
                </p>
              </div>

              <div>
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-soft)]">
                  Estimasi selesai
                </p>
                <p className="mt-1 text-sm text-[color:var(--bjork-text)]">
                  {formatDateTime(order.estimated_finish_at)}
                </p>
              </div>

              <div>
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-soft)]">
                  Estimasi biaya
                </p>
                <p className="mt-1 text-sm font-semibold text-[color:var(--bjork-text)]">
                  {formatRupiah(order.total_amount)}
                </p>
              </div>

              <div>
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-soft)]">
                  Teknisi
                </p>
                <p className="mt-1 text-sm text-[color:var(--bjork-text)]">
                  {order.technician?.full_name ?? "Belum ditugaskan"}
                </p>
              </div>

              {equipment.length > 0 ? (
                <div className="sm:col-span-2">
                  <p className="text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-soft)]">
                    Kelengkapan unit
                  </p>
                  <p className="mt-1 text-sm text-[color:var(--bjork-text)]">
                    {equipment
                      .map((item) => `${item.returned ? "✓" : "○"} ${item.label}`)
                      .join(" · ")}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[color:var(--bjork-text-muted)]">
                    {equipment.filter((item) => item.returned).length}/
                    {equipment.length} bawaan dikembalikan
                  </p>
                </div>
              ) : null}
            </div>

            <div className="mt-5 space-y-4 border-t border-[color:var(--bjork-border)] pt-4">
              <div>
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-soft)]">
                  Keluhan
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-[color:var(--bjork-text)]">
                  {order.complaint}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-soft)]">
                  Diagnosa
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-[color:var(--bjork-text)]">
                  {order.diagnosis ?? "—"}
                </p>
              </div>
              {order.device?.notes ? (
                <div>
                  <p className="text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-soft)]">
                    Catatan perangkat
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm text-[color:var(--bjork-text)]">
                    {order.device.notes}
                  </p>
                </div>
              ) : null}
            </div>
          </Card>

          <OrderAttachments
            orderId={order.id}
            attachments={attachments}
            canUpload={canUpload}
            canDelete={canManageOrders && canAssign}
          />

          <Card>
            <h2 className="text-[13.5px] font-semibold">Riwayat status</h2>
            <p className="mt-0.5 text-[12px] text-[color:var(--bjork-text-muted)]">
              Catatan append-only dari setiap perubahan status.
            </p>

            {history.length === 0 ? (
              <p className="mt-4 text-sm text-[color:var(--bjork-text-muted)]">
                Belum ada riwayat perubahan status.
              </p>
            ) : (
              <ol className="mt-4 space-y-4">
                {history.map((entry) => (
                  <li key={entry.id} className="flex gap-3">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--bjork-accent)]" />
                    <div className="min-w-0 flex-1 border-b border-[color:var(--bjork-border)] pb-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <ServiceStatusBadge status={entry.to_status} />
                        <span className="text-xs text-[color:var(--bjork-text-muted)]">
                          {formatDateTime(entry.created_at)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[color:var(--bjork-text-muted)]">
                        Dari{" "}
                        {entry.from_status
                          ? serviceStatusLabels[entry.from_status]
                          : "awal"}{" "}
                        · oleh {entry.staff?.full_name || "staf"}
                      </p>
                      {entry.note ? (
                        <p className="mt-1 whitespace-pre-line text-sm text-[color:var(--bjork-text)]">
                          {entry.note}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <OrderDetailManager
          order={order}
          warranty={warranty}
          canManage={can(session.permissions, "orders", "manage")}
          canDelete={can(session.permissions, "orders", "delete")}
          canApproveCancel={session.role === "owner"}
          hasInvoice={Boolean(invoice)}
          invoiceStatus={invoice?.status ?? null}
          canAssign={canAssign}
          channelPosted={channelPosted}
          beforePhotoCount={beforePhotoCount}
          technicians={technicians}
          referrals={referrals}
        />
      </div>
    </>
  );
}
