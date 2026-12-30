import { canAccessOrder } from "@/lib/admin/order-access";
import {
  canTransitionOrder,
  orderStatusNote,
  orderStatusStepError,
  pickupInvoiceBlocker,
} from "@/lib/admin/status-flow";
import { serviceStatusLabels } from "@/lib/admin/format";
import { loadStatusUpdatePhotoUrls, postOrderUpdate } from "@/lib/telegram/channel";
import { getStaffSession, isOwner, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseBody } from "@/lib/supabase/http";
import { orderStatusSchema, uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

/**
 * Satu-satunya jalur perubahan status. Fungsi database
 * `change_order_status` mengubah order + menulis riwayat secara atomik.
 */
export async function POST(request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "orders", "manage");
  if (forbidden) return forbidden;

  const rawId = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawId.id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const body = await parseBody(request, orderStatusSchema);
  if ("error" in body) return body.error;

  if (body.data.status === "batal") {
    if (!isOwner(session)) {
      return jsonError("Hanya owner yang boleh membatalkan order. Minta owner membatalkan order ini.", 403);
    }
    if (!body.data.cancellation_reason) {
      return jsonError("Alasan pembatalan wajib diisi saat membatalkan order.", 422);
    }
  }

  if (body.data.status === "diambil") {
    if (session.role === "teknisi") {
      return jsonError("Hanya owner/admin yang boleh menyerahkan unit. Minta owner/admin memproses penyerahan ini.", 403);
    }
  }

  const supabase = await createSupabaseServerClient();
  const { data: current, error: currentError } = await supabase
    .from("service_orders")
    .select("status, assigned_technician_id, diagnosis, total_amount, equipment")
    .eq("id", parsedId.data)
    .maybeSingle<{
      status: string;
      assigned_technician_id: string | null;
      diagnosis: string | null;
      total_amount: number | null;
      equipment: { label: string; returned: boolean }[] | null;
    }>();

  const currentMapped = dbErrorResponse(currentError);
  if (currentMapped) return currentMapped;
  if (!current || !canAccessOrder(session.role, session.userId, current)) {
    return jsonError("Order tidak ditemukan atau tidak dapat diakses. Muat ulang daftar order lalu pilih order yang masih ada.", 404);
  }

  if (
    body.data.returned_equipment !== undefined &&
    body.data.equipment_snapshot !== undefined &&
    (body.data.equipment_snapshot.length !== current.equipment?.length ||
      body.data.equipment_snapshot.some(
        (label, index) => label !== current.equipment?.[index]?.label,
      ))
  ) {
    return jsonError(
      "Perlengkapan berubah. Muat ulang order sebelum menyerahkan unit.",
      422,
    );
  }

  // Unit tidak diserahkan sebelum pembayaran lunas (aturan bisnis, bukan UI saja).
  if (body.data.status === "diambil") {
    const { data: invoice, error: invoiceError } = await supabase
      .from("invoices")
      .select("status")
      .eq("order_id", parsedId.data)
      .maybeSingle<{ status: string }>();
    const invoiceMapped = dbErrorResponse(invoiceError);
    if (invoiceMapped) return invoiceMapped;
    const blocker = pickupInvoiceBlocker(
      (invoice?.status as "draft" | "terkirim" | "lunas" | "batal" | undefined) ?? null,
    );
    if (blocker) return jsonError(blocker, 422);
  }

  const from = current.status as Parameters<typeof canTransitionOrder>[0];
  const to = body.data.status;
  if (from !== to && !canTransitionOrder(from, to)) {
    return jsonError(
      `Status tidak bisa berpindah dari ${serviceStatusLabels[from] ?? from} ke ${serviceStatusLabels[to] ?? to}. Muat ulang halaman lalu pilih status yang tersedia.`,
      422,
    );
  }

  const stepError = orderStatusStepError(
    body.data.status,
    {
      diagnosis: current.diagnosis,
      totalAmount: Number(current.total_amount ?? 0),
    },
    { note: body.data.note, approval: body.data.approval },
  );
  if (stepError) return jsonError(stepError, 422);

  const { data, error } = await supabase.rpc("change_order_status", {
    p_order_id: parsedId.data,
    p_new_status: body.data.status,
    p_note: orderStatusNote(body.data.note, body.data.approval === true),
    p_warranty_days: body.data.warranty_days ?? null,
    p_warranty_terms: body.data.warranty_terms ?? null,
    p_returned_equipment: body.data.returned_equipment ?? null,
    p_equipment_snapshot: body.data.equipment_snapshot ?? null,
    p_public_note: body.data.public_note ?? null,
    p_cancellation_reason: body.data.cancellation_reason ?? null,
    p_cancellation_note: body.data.cancellation_note ?? null,
  });

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;

  const updated = data as { ticket_number?: string } | null;
  if (updated?.ticket_number) {
    const photoUrls = await loadStatusUpdatePhotoUrls(parsedId.data);
    await postOrderUpdate({
      orderId: parsedId.data,
      ticket: updated.ticket_number,
      status: body.data.status,
      note: body.data.public_note ?? null,
      photoUrls,
    });
  }

  return jsonOk(data);
}
