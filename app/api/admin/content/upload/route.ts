import {
  MAX_ATTACHMENT_BYTES,
  attachmentExtension,
  validateAttachment,
} from "@/lib/admin/attachments";
import { logAudit } from "@/lib/admin/audit";
import { deleteUnusedGalleryImage } from "@/lib/admin/site-content-storage";
import { GALLERY_BUCKET } from "@/lib/site-content";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { jsonError, jsonOk, parseBody, storageErrorResponse } from "@/lib/supabase/http";
import { uploadedImageCleanupSchema } from "@/lib/supabase/schemas";

export async function POST(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "content", "manage");
  if (forbidden) return forbidden;

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_ATTACHMENT_BYTES + 64 * 1024) {
    return jsonError("Ukuran foto maksimal 5 MB. Kompres foto lalu unggah lagi.", 413);
  }

  const form = await request.formData().catch(() => null);
  if (!form) return jsonError("Body harus form-data yang valid. Muat ulang halaman lalu pilih foto lagi.", 400);

  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("Berkas foto wajib diisi. Pilih satu foto JPG, PNG, atau WebP lalu unggah lagi.", 422);

  const invalid = validateAttachment(file);
  if (invalid) return jsonError(invalid, 422);

  const extension = attachmentExtension(file.type) ?? "bin";
  const path = `${crypto.randomUUID()}.${extension}`;

  // Bucket publik tanpa policy staf; unggah memakai service role setelah
  // sesi dan izin diperiksa di atas.
  const storage = createSupabaseAdminClient();
  const { error: uploadError } = await storage.storage
    .from(GALLERY_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });

  if (uploadError) {
    return (
      storageErrorResponse(uploadError, GALLERY_BUCKET) ??
      jsonError(
        "Gagal mengunggah foto ke storage. Coba unggah lagi beberapa saat lagi.",
        400,
      )
    );
  }

  const { data } = storage.storage.from(GALLERY_BUCKET).getPublicUrl(path);

  await logAudit({
    action: "content.image.upload",
    entity: "storage",
    entityId: path,
    metadata: { size: file.size, type: file.type },
  });

  // shortcut: unggahan hanya terjadi saat simpan; rollback best-effort bila
  // simpan DB gagal. File bisa yatim kalau rollback gagal/terputus.
  return jsonOk({ url: data.publicUrl }, 201);
}

export async function DELETE(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "content", "manage");
  if (forbidden) return forbidden;

  const body = await parseBody(request, uploadedImageCleanupSchema);
  if ("error" in body) return body.error;

  await deleteUnusedGalleryImage(body.data.url);
  return jsonOk({ deleted: true });
}
