import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseBody, parseQuery } from "@/lib/supabase/http";
import {
  deleteSparepartCategoryQuerySchema,
  sparepartCategoryUpdateSchema,
  uuidParamSchema,
} from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) {
    return jsonError(
      "Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.",
      401,
    );
  }

  const forbidden = requirePermission(session, "spareparts", "manage");
  if (forbidden) return forbidden;

  const rawId = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawId.id);
  if (!parsedId.success) {
    return jsonError("ID kategori tidak valid. Muat ulang halaman lalu coba lagi.", 422);
  }

  const body = await parseBody(request, sparepartCategoryUpdateSchema);
  if ("error" in body) return body.error;
  if (Object.keys(body.data).length === 0) {
    return jsonError(
      "Tidak ada field yang dikirim untuk diubah. Ubah nama atau kode kategori lalu simpan lagi.",
      422,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("sparepart_categories")
    .update(body.data)
    .eq("id", parsedId.data)
    .select("id, name, code")
    .maybeSingle();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) {
    return jsonError(
      "Kategori tidak ditemukan. Muat ulang halaman sparepart lalu pilih kategori yang masih ada.",
      404,
    );
  }

  return jsonOk(data);
}

export async function DELETE(request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) {
    return jsonError(
      "Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.",
      401,
    );
  }

  const forbidden = requirePermission(session, "spareparts", "delete");
  if (forbidden) return forbidden;

  const rawId = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawId.id);
  if (!parsedId.success) {
    return jsonError("ID kategori tidak valid. Muat ulang halaman lalu coba lagi.", 422);
  }

  const query = parseQuery(request, deleteSparepartCategoryQuerySchema);
  if ("error" in query) return query.error;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("delete_sparepart_category", {
    p_id: parsedId.data,
    p_move_to: query.data.move_to ?? null,
  });

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;

  return jsonOk({
    deleted: true,
    id: parsedId.data,
    moved: typeof data === "number" ? data : 0,
  });
}
