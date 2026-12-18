import { logAudit } from "@/lib/admin/audit";
import { canAccessOrder } from "@/lib/admin/order-access";
import { canTransitionOrder } from "@/lib/admin/status-flow";
import type { ServiceStatus } from "@/lib/admin/types";
import { getStaffSession, isOwner, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseBody } from "@/lib/supabase/http";
import { orderCancelRequestSchema, uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

const ORDER_SELECT =
  "id, ticket_number, status, assigned_technician_id, cancel_requested_at";

async function loadOrder(id: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("service_orders")
    .select(ORDER_SELECT)
    .eq("id", id)
    .maybeSingle<{
      id: string;
      ticket_number: string;
      status: ServiceStatus;
      assigned_technician_id: string | null;
      cancel_requested_at: string | null;
    }>();

  return { supabase, data, mappedError: dbErrorResponse(error) };
}

/**
 * Admin/teknisi mengajukan pembatalan. Status order tidak berubah; owner
 * memutuskan lewat alur `batal` biasa atau menolak lewat DELETE.
 */
export async function POST(request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "orders", "manage");
  if (forbidden) return forbidden;

  const rawId = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawId.id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const body = await parseBody(request, orderCancelRequestSchema);
  if ("error" in body) return body.error;

  const { supabase, data: current, mappedError } = await loadOrder(parsedId.data);
  if (mappedError) return mappedError;
  if (!current || !canAccessOrder(session.role, session.userId, current)) {
    return jsonError("Order tidak ditemukan atau tidak dapat diakses. Muat ulang daftar order lalu pilih order yang masih ada.", 404);
  }

  if (!canTransitionOrder(current.status, "batal")) {
    return jsonError("Order pada status ini tidak bisa dibatalkan. Muat ulang halaman order lalu pilih aksi yang tersedia.", 422);
  }

  if (current.cancel_requested_at) {
    return jsonError("Sudah ada pengajuan pembatalan untuk order ini. Tunggu owner meninjau pengajuan yang ada.", 409);
  }

  const { data, error } = await supabase
    .from("service_orders")
    .update({
      cancel_requested_at: new Date().toISOString(),
      cancel_requested_by: session.userId,
      cancel_request_reason: body.data.reason,
    })
    .eq("id", parsedId.data)
    .select("id")
    .maybeSingle<{ id: string }>();

  const updateMapped = dbErrorResponse(error);
  if (updateMapped) return updateMapped;
  if (!data) return jsonError("Order tidak ditemukan atau tidak dapat diakses. Muat ulang daftar order lalu pilih order yang masih ada.", 404);

  await logAudit({
    action: "order.cancel_request",
    entity: "service_orders",
    entityId: data.id,
    metadata: {
      ticket_number: current.ticket_number,
      reason: body.data.reason,
    },
  });

  return jsonOk(data);
}

/** Owner menolak pengajuan; kolom pengajuan dikosongkan. */
export async function DELETE(_request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  if (!isOwner(session)) {
    return jsonError("Hanya owner yang boleh menolak pengajuan batal. Minta owner meninjau pengajuan ini.", 403);
  }

  const rawId = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawId.id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const { supabase, data: current, mappedError } = await loadOrder(parsedId.data);
  if (mappedError) return mappedError;
  if (!current) return jsonError("Order tidak ditemukan atau tidak dapat diakses. Muat ulang daftar order lalu pilih order yang masih ada.", 404);
  if (!current.cancel_requested_at) {
    return jsonError("Tidak ada pengajuan pembatalan untuk order ini. Muat ulang halaman order lalu coba lagi.", 404);
  }

  const { data, error } = await supabase
    .from("service_orders")
    .update({
      cancel_requested_at: null,
      cancel_requested_by: null,
      cancel_request_reason: null,
    })
    .eq("id", parsedId.data)
    .select("id")
    .maybeSingle<{ id: string }>();

  const updateMapped = dbErrorResponse(error);
  if (updateMapped) return updateMapped;
  if (!data) return jsonError("Order tidak ditemukan atau tidak dapat diakses. Muat ulang daftar order lalu pilih order yang masih ada.", 404);

  await logAudit({
    action: "order.cancel_reject",
    entity: "service_orders",
    entityId: data.id,
    metadata: { ticket_number: current.ticket_number },
  });

  return jsonOk(data);
}
