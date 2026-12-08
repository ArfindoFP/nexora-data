import { logAudit } from "@/lib/admin/audit";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import {
  dbErrorResponse,
  jsonError,
  jsonOk,
  parseBody,
} from "@/lib/supabase/http";
import { referralCreateSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Tidak terautentikasi", 401);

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
    return jsonError("Kode referral sudah digunakan.", 409);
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
