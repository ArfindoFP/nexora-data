import { logAudit } from "@/lib/admin/audit";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import {
  dbErrorResponse,
  jsonError,
  jsonOk,
  parseBody,
} from "@/lib/supabase/http";
import { referralIsActive } from "@/lib/admin/referral";
import type { Referral, ReferralOption } from "@/lib/admin/types";
import { referralCreateSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("referral_codes")
    .select("id, code, is_active, starts_at, ends_at, discount_type, discount_value")
    .order("code", { ascending: true })
    .limit(200);

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;

  const items: ReferralOption[] = ((data ?? []) as Referral[])
    .filter((referral) => referralIsActive(referral))
    .map((referral) => ({ id: referral.id, code: referral.code }));

  return jsonOk({ items, total: items.length });
}

export async function POST(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "referrals", "manage");
  if (forbidden) return forbidden;

  const body = await parseBody(request, referralCreateSchema);
  if ("error" in body) return body.error;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("referral_codes")
    .insert(body.data)
    .select("*")
    .single();

  if (error?.code === "23505") {
    return jsonError("Kode referral sudah digunakan order lain. Pilih kode lain atau hapus relasinya dulu.", 409);
  }
  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;

  await logAudit({
    action: "referral.create",
    entity: "referral_codes",
    entityId: data.id,
    metadata: { code: data.code },
  });

  return jsonOk(data, 201);
}
