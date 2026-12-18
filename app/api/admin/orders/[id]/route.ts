import { ATTACHMENT_BUCKET } from "@/lib/admin/attachments";
import { logAudit } from "@/lib/admin/audit";
import {
  canAccessOrder,
  canCreateOrders,
  orderFieldAllowed,
} from "@/lib/admin/order-access";
import { referralIsActive } from "@/lib/admin/referral";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseBody } from "@/lib/supabase/http";
import { orderUpdateSchema, uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ORDER_SELECT =
  "*, customer:customers(full_name, phone), device:devices(device_type, brand, model), technician:profiles!assigned_technician_id(full_name)";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const rawId = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawId.id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("service_orders")
    .select(ORDER_SELECT)
    .eq("id", parsedId.data)
    .maybeSingle();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Order servis tidak ditemukan. Muat ulang daftar order lalu pilih order yang masih ada.", 404);
  if (!canAccessOrder(session.role, session.userId, data)) {
    return jsonError("Order servis tidak ditemukan. Muat ulang daftar order lalu pilih order yang masih ada.", 404);
  }

  return jsonOk(data);
}

export async function PATCH(request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "orders", "manage");
  if (forbidden) return forbidden;

  const rawId = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawId.id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const body = await parseBody(request, orderUpdateSchema);
  if ("error" in body) return body.error;
  if (Object.keys(body.data).length === 0) {
    return jsonError("Tidak ada field yang dikirim untuk diubah. Ubah minimal satu isian lalu simpan lagi.", 422);
  }

  const supabase = await createSupabaseServerClient();
  const { data: current, error: currentError } = await supabase
    .from("service_orders")
    .select("id, assigned_technician_id")
    .eq("id", parsedId.data)
    .maybeSingle<{ id: string; assigned_technician_id: string | null }>();

  const currentMapped = dbErrorResponse(currentError);
  if (currentMapped) return currentMapped;
  if (!current || !canAccessOrder(session.role, session.userId, current)) {
    return jsonError("Order servis tidak ditemukan. Muat ulang daftar order lalu pilih order yang masih ada.", 404);
  }

  const forbiddenFields = Object.keys(body.data).filter(
    (field) => !orderFieldAllowed(session.role, field),
  );
  if (forbiddenFields.length > 0) {
    return jsonError("Role Anda tidak boleh mengubah field order tersebut. Hanya owner yang dapat mengubah field tersebut.", 403);
  }

  if (body.data.referral_code_id) {
    const { data: referral } = await supabase
      .from("referral_codes")
      .select("is_active, starts_at, ends_at, discount_type, discount_value")
      .eq("id", body.data.referral_code_id)
      .maybeSingle<{
        is_active: boolean;
        starts_at: string | null;
        ends_at: string | null;
        discount_type: "percent" | "amount";
        discount_value: number;
      }>();
    if (!referral || !referralIsActive(referral)) {
      return jsonError("Kode referral tidak ditemukan atau tidak berlaku. Pilih kode referral yang masih aktif lalu simpan lagi.", 422);
    }
  }

  const { data, error } = await supabase
    .from("service_orders")
    .update(body.data)
    .eq("id", parsedId.data)
    .select(ORDER_SELECT)
    .maybeSingle();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Order servis tidak ditemukan. Muat ulang daftar order lalu pilih order yang masih ada.", 404);

  return jsonOk(data);
}

export async function DELETE(_request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "orders", "delete");
  if (forbidden) return forbidden;

  if (!canCreateOrders(session.role)) {
    return jsonError("Teknisi tidak boleh menghapus order. Minta owner/admin menghapus order ini.", 403);
  }

  const rawId = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawId.id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  const { data: attachments, error: attachmentsError } = await admin
    .from("service_attachments")
    .select("storage_path")
    .eq("order_id", parsedId.data);

  if (attachmentsError) {
    console.error("ambil lampiran order gagal:", attachmentsError);
  }
  const storagePaths = (attachments ?? [])
    .map((row) => row.storage_path)
    .filter((path): path is string => Boolean(path));

  const { data, error } = await supabase
    .from("service_orders")
    .delete()
    .eq("id", parsedId.data)
    .select("id, ticket_number")
    .maybeSingle();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Order servis tidak ditemukan. Muat ulang daftar order lalu pilih order yang masih ada.", 404);

  if (storagePaths.length > 0) {
    const { error: removeError } = await admin.storage
      .from(ATTACHMENT_BUCKET)
      .remove(storagePaths);
    if (removeError) console.error("bersihkan foto order gagal:", removeError);
  }

  await logAudit({
    action: "order.delete",
    entity: "service_orders",
    entityId: data.id,
    metadata: { ticket_number: data.ticket_number },
  });

  return jsonOk({ deleted: true, id: data.id });
}
