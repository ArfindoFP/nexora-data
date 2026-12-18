import { revalidateTag } from "next/cache";

import { logAudit } from "@/lib/admin/audit";
import {
  changedImageUrls,
  deleteUnusedGalleryImage,
} from "@/lib/admin/site-content-storage";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import {
  dbErrorResponse,
  jsonError,
  jsonOk,
  parseBody,
} from "@/lib/supabase/http";
import { galleryItemUpdateSchema, uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "content", "manage");
  if (forbidden) return forbidden;

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const body = await parseBody(request, galleryItemUpdateSchema);
  if ("error" in body) return body.error;
  if (Object.keys(body.data).length === 0) {
    return jsonError("Tidak ada field yang dikirim untuk diubah. Ubah minimal satu isian lalu simpan lagi.", 422);
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: existingError } = await supabase
    .from("gallery_items")
    .select("id, before_url, after_url")
    .eq("id", parsedId.data)
    .maybeSingle<{ id: string; before_url: string; after_url: string }>();

  const mappedExisting = dbErrorResponse(existingError);
  if (mappedExisting) return mappedExisting;
  if (!existing) return jsonError("Item galeri tidak ditemukan. Muat ulang halaman konten lalu pilih item yang masih ada.", 404);

  const { data, error } = await supabase
    .from("gallery_items")
    .update(body.data)
    .eq("id", parsedId.data)
    .select("*")
    .maybeSingle();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Item galeri tidak ditemukan. Muat ulang halaman konten lalu pilih item yang masih ada.", 404);

  for (const oldUrl of changedImageUrls(
    { before_url: existing.before_url, after_url: existing.after_url },
    { before_url: body.data.before_url, after_url: body.data.after_url },
  )) {
    await deleteUnusedGalleryImage(oldUrl);
  }

  await logAudit({
    action: "content.gallery.update",
    entity: "gallery_items",
    entityId: data.id,
    metadata: { fields: Object.keys(body.data) },
  });

  revalidateTag("site-content", "max");

  return jsonOk(data);
}

export async function DELETE(_request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "content", "delete");
  if (forbidden) return forbidden;

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: existingError } = await supabase
    .from("gallery_items")
    .select("id, before_url, after_url")
    .eq("id", parsedId.data)
    .maybeSingle<{ id: string; before_url: string; after_url: string }>();

  const mappedExisting = dbErrorResponse(existingError);
  if (mappedExisting) return mappedExisting;
  if (!existing) return jsonError("Item galeri tidak ditemukan. Muat ulang halaman konten lalu pilih item yang masih ada.", 404);

  const { error } = await supabase
    .from("gallery_items")
    .delete()
    .eq("id", parsedId.data);

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;

  await deleteUnusedGalleryImage(existing.before_url);
  await deleteUnusedGalleryImage(existing.after_url);

  await logAudit({
    action: "content.gallery.delete",
    entity: "gallery_items",
    entityId: parsedId.data,
    metadata: {
      before_url: existing.before_url,
      after_url: existing.after_url,
    },
  });

  revalidateTag("site-content", "max");

  return jsonOk({ id: parsedId.data });
}
