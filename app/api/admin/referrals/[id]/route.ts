import { logAudit } from "@/lib/admin/audit";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import {
  dbErrorResponse,
  jsonError,
  jsonOk,
  parseBody,
} from "@/lib/supabase/http";
import {
  referralUpdateSchema,
  uuidParamSchema,
} from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "referrals", "manage");
  if (forbidden) return forbidden;

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const body = await parseBody(request, referralUpdateSchema);
  if ("error" in body) return body.error;
  if (Object.keys(body.data).length === 0) {
    return jsonError("Tidak ada field yang dikirim untuk diubah. Ubah minimal satu isian lalu simpan lagi.", 422);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("referral_codes")
    .update(body.data)
    .eq("id", parsedId.data)
    .select("*")
    .maybeSingle();

  if (error?.code === "23505") {
    return jsonError("Kode referral sudah digunakan order lain. Pilih kode lain atau hapus relasinya dulu.", 409);
  }
  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Kode referral tidak ditemukan. Muat ulang daftar referral lalu pilih kode yang ada.", 404);

  await logAudit({
    action: "referral.update",
    entity: "referral_codes",
    entityId: data.id,
    metadata: { code: data.code, is_active: data.is_active },
  });

  return jsonOk(data);
}

export async function DELETE(_request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "referrals", "delete");
  if (forbidden) return forbidden;

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("referral_codes")
    .delete()
    .eq("id", parsedId.data)
    .select("id, code")
    .maybeSingle();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Kode referral tidak ditemukan. Muat ulang daftar referral lalu pilih kode yang ada.", 404);

  await logAudit({
    action: "referral.delete",
    entity: "referral_codes",
    entityId: data.id,
    metadata: { code: data.code },
  });

  return jsonOk({ deleted: true, id: data.id });
}
