import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseQuery } from "@/lib/supabase/http";
import { listCandidatesQuerySchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "warranties", "manage");
  if (forbidden) return forbidden;

  const query = parseQuery(request, listCandidatesQuerySchema);
  if ("error" in query) return query.error;

  const { search, limit, offset } = query.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("list_warranty_candidate_orders", {
    p_search: search ?? "",
    p_limit: limit,
    p_offset: offset,
  });

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;

  return jsonOk(data ?? { items: [], total: 0 });
}
