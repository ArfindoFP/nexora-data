import { logAudit } from "@/lib/admin/audit";
import { ATTACHMENT_BUCKET } from "@/lib/admin/attachments";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk } from "@/lib/supabase/http";
import { uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string; attachmentId: string }> };

export async function DELETE(_request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "orders", "manage");
  if (forbidden) return forbidden;

  if (session.role === "teknisi") {
    return jsonError("Hanya owner/admin yang boleh menghapus foto. Minta owner/admin menghapus foto ini.", 403);
  }

  const rawParams = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawParams.id);
  const parsedAttachmentId = uuidParamSchema.safeParse(rawParams.attachmentId);
  if (!parsedId.success || !parsedAttachmentId.success) {
    return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("service_attachments")
    .select("id, storage_path")
    .eq("id", parsedAttachmentId.data)
    .eq("order_id", parsedId.data)
    .maybeSingle();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Foto tidak ditemukan. Muat ulang halaman order lalu pilih foto yang masih ada.", 404);

  // Metadata dihapus dulu supaya foto langsung hilang dari UI. Berkas storage
  // dibersihkan setelahnya; bila gagal, objek yatim hanya dicatat di log.
  const { data: deleted, error: deleteError } = await supabase
    .from("service_attachments")
    .delete()
    .eq("id", data.id)
    .eq("order_id", parsedId.data)
    .select("id")
    .maybeSingle();

  const mappedDelete = dbErrorResponse(deleteError);
  if (mappedDelete) return mappedDelete;
  if (!deleted) {
    return jsonError(
      "Foto tidak ditemukan. Muat ulang halaman order lalu pilih foto yang masih ada.",
      404,
    );
  }

  const { error: removeError } = await createSupabaseAdminClient()
    .storage.from(ATTACHMENT_BUCKET)
    .remove([data.storage_path]);

  if (removeError) {
    console.error("attachment delete storage:", removeError);
  }

  await logAudit({
    action: "attachment.delete",
    entity: "service_attachment",
    entityId: data.id,
    metadata: { order_id: parsedId.data },
  });

  return jsonOk({ deleted: true });
}
