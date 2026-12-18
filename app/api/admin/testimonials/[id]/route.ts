import { logAudit } from "@/lib/admin/audit";
import {
  changedImageUrls,
  deleteUnusedGalleryImage,
} from "@/lib/admin/site-content-storage";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseBody } from "@/lib/supabase/http";
import { testimonialPatchSchema, uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "testimonials", "manage");
  if (forbidden) return forbidden;

  const rawId = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawId.id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const body = await parseBody(request, testimonialPatchSchema);
  if ("error" in body) return body.error;

  const supabase = await createSupabaseServerClient();
  const { status, featured, avatar_url } = body.data;
  const update: Record<string, unknown> = {};

  if (status !== undefined) {
    // `menunggu` = tarik dari situs; constraint DB mewajibkan kedua kolom ini null.
    const withdrawing = status === "menunggu";
    update.status = status;
    update.moderated_by = withdrawing ? null : session.userId;
    update.moderated_at = withdrawing ? null : new Date().toISOString();
  }

  // Menandai sorotan tidak boleh mengubah siapa/kapan dimoderasi.
  if (featured !== undefined) update.featured = featured;

  // Foto profil: null = hapus, string = ganti, undefined = tidak diubah.
  if (avatar_url !== undefined) update.avatar_url = avatar_url;

  let previousAvatar: string | null = null;
  if (avatar_url !== undefined) {
    const { data: existing, error: existingError } = await supabase
      .from("testimonials")
      .select("avatar_url")
      .eq("id", parsedId.data)
      .maybeSingle<{ avatar_url: string | null }>();

    const mappedExisting = dbErrorResponse(existingError);
    if (mappedExisting) return mappedExisting;
    if (!existing) return jsonError("Testimoni tidak ditemukan. Muat ulang daftar testimoni lalu pilih testimoni yang masih ada.", 404);
    previousAvatar = existing.avatar_url;
  }

  const { data, error } = await supabase
    .from("testimonials")
    .update(update)
    .eq("id", parsedId.data)
    .select("*")
    .maybeSingle();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Testimoni tidak ditemukan. Muat ulang daftar testimoni lalu pilih testimoni yang masih ada.", 404);

  if (avatar_url !== undefined) {
    for (const oldUrl of changedImageUrls(
      { avatar_url: previousAvatar },
      { avatar_url },
    )) {
      await deleteUnusedGalleryImage(oldUrl);
    }
  }

  await logAudit({
    action: "testimonial.moderate",
    entity: "testimonials",
    entityId: parsedId.data,
    metadata: { status, featured },
  });

  return jsonOk(data);
}

export async function DELETE(_request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "testimonials", "delete");
  if (forbidden) return forbidden;

  const rawId = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawId.id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("testimonials")
    .delete()
    .eq("id", parsedId.data)
    .select("id, avatar_url")
    .maybeSingle<{ id: string; avatar_url: string | null }>();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Testimoni tidak ditemukan. Muat ulang daftar testimoni lalu pilih testimoni yang masih ada.", 404);

  await deleteUnusedGalleryImage(data.avatar_url);

  await logAudit({
    action: "testimonial.delete",
    entity: "testimonials",
    entityId: data.id,
  });

  return jsonOk({ deleted: true, id: data.id });
}
