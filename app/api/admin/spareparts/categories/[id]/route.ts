import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseBody } from "@/lib/supabase/http";
import {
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

export async function DELETE(_request: Request, context: Context) {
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

  const supabase = await createSupabaseServerClient();
  const { data: category, error: findError } = await supabase
    .from("sparepart_categories")
    .select("id, name")
    .eq("id", parsedId.data)
    .maybeSingle();

  const findMapped = dbErrorResponse(findError);
  if (findMapped) return findMapped;
  if (!category) {
    return jsonError(
      "Kategori tidak ditemukan. Muat ulang halaman sparepart lalu pilih kategori yang masih ada.",
      404,
    );
  }

  const [totalResult, usedResult] = await Promise.all([
    supabase
      .from("sparepart_categories")
      .select("id", { count: "exact", head: true }),
    supabase
      .from("spareparts")
      .select("id", { count: "exact", head: true })
      .eq("category", category.name),
  ]);

  const totalMapped = dbErrorResponse(totalResult.error);
  if (totalMapped) return totalMapped;
  const usedMapped = dbErrorResponse(usedResult.error);
  if (usedMapped) return usedMapped;

  if ((totalResult.count ?? 0) <= 1) {
    return jsonError(
      "Minimal satu kategori harus tersisa. Tambah kategori lain dulu sebelum menghapus kategori terakhir.",
      409,
    );
  }

  const used = usedResult.count ?? 0;
  if (used > 0) {
    return jsonError(
      `Kategori "${category.name}" masih dipakai oleh ${used} sparepart. Pindahkan sparepart itu ke kategori lain dulu sebelum menghapus kategori ini.`,
      409,
    );
  }

  const { data, error } = await supabase
    .from("sparepart_categories")
    .delete()
    .eq("id", parsedId.data)
    .select("id")
    .maybeSingle();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) {
    return jsonError(
      "Kategori tidak ditemukan. Muat ulang halaman sparepart lalu pilih kategori yang masih ada.",
      404,
    );
  }

  return jsonOk({ deleted: true, id: data.id });
}
