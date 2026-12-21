import { normalizeCategoryCode } from "@/lib/admin/sparepart-categories";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseQuery } from "@/lib/supabase/http";
import { nextSparepartSkuQuerySchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const session = await getStaffSession();
  if (!session) {
    return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);
  }

  const forbidden = requirePermission(session, "spareparts", "manage");
  if (forbidden) return forbidden;

  const query = parseQuery(request, nextSparepartSkuQuerySchema);
  if ("error" in query) return query.error;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("reserve_sparepart_sku", {
    p_code: normalizeCategoryCode(query.data.code),
  });

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) {
    return jsonError("Gagal membuat SKU otomatis. Isi SKU manual lalu coba lagi.", 500);
  }

  return jsonOk({ sku: data });
}
