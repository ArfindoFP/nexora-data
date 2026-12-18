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
import { serviceOfferingUpdateSchema, uuidParamSchema } from "@/lib/supabase/schemas";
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

  const body = await parseBody(request, serviceOfferingUpdateSchema);
  if ("error" in body) return body.error;
  if (Object.keys(body.data).length === 0) {
    return jsonError("Tidak ada field yang dikirim untuk diubah. Ubah minimal satu isian lalu simpan lagi.", 422);
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: existingError } = await supabase
    .from("service_offerings")
    .select("id, image_url")
    .eq("id", parsedId.data)
    .maybeSingle<{ id: string; image_url: string | null }>();

  const mappedExisting = dbErrorResponse(existingError);
  if (mappedExisting) return mappedExisting;
  if (!existing) return jsonError("Layanan tidak ditemukan. Muat ulang halaman konten lalu pilih layanan yang masih ada.", 404);

  const { data, error } = await supabase
    .from("service_offerings")
    .update(body.data)
    .eq("id", parsedId.data)
    .select("*")
    .maybeSingle();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Layanan tidak ditemukan. Muat ulang halaman konten lalu pilih layanan yang masih ada.", 404);

  for (const oldUrl of changedImageUrls(
    { image_url: existing.image_url },
    { image_url: body.data.image_url },
  )) {
    await deleteUnusedGalleryImage(oldUrl);
  }

  await logAudit({
    action: "content.service.update",
    entity: "service_offerings",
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
    .from("service_offerings")
    .select("id, image_url")
    .eq("id", parsedId.data)
    .maybeSingle<{ id: string; image_url: string | null }>();

  const mappedExisting = dbErrorResponse(existingError);
  if (mappedExisting) return mappedExisting;
  if (!existing) return jsonError("Layanan tidak ditemukan. Muat ulang halaman konten lalu pilih layanan yang masih ada.", 404);

  const { error } = await supabase
    .from("service_offerings")
    .delete()
    .eq("id", parsedId.data);

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;

  await deleteUnusedGalleryImage(existing.image_url);

  await logAudit({
    action: "content.service.delete",
    entity: "service_offerings",
    entityId: parsedId.data,
    metadata: { image_url: existing.image_url },
  });

  revalidateTag("site-content", "max");

  return jsonOk({ id: parsedId.data });
}
