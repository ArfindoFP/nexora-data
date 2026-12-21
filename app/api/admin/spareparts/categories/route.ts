import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseBody } from "@/lib/supabase/http";
import { sparepartCategoryCreateSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const session = await getStaffSession();
  if (!session) {
    return jsonError(
      "Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.",
      401,
    );
  }

  const forbidden = requirePermission(session, "spareparts", "manage");
  if (forbidden) return forbidden;

  const body = await parseBody(request, sparepartCategoryCreateSchema);
  if ("error" in body) return body.error;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("sparepart_categories")
    .insert(body.data)
    .select("id, name, code")
    .single();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) {
    return jsonError(
      "Gagal menambah kategori. Muat ulang halaman sparepart lalu coba lagi.",
      500,
    );
  }

  return jsonOk(data, 201);
}
