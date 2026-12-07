import {
  MAX_ATTACHMENT_BYTES,
  attachmentExtension,
  validateAttachment,
} from "@/lib/admin/attachments";
import { logAudit } from "@/lib/admin/audit";
import { GALLERY_BUCKET } from "@/lib/site-content";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { jsonError, jsonOk } from "@/lib/supabase/http";

export async function POST(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Tidak terautentikasi", 401);

  const forbidden = requirePermission(session, "content", "manage");
  if (forbidden) return forbidden;

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_ATTACHMENT_BYTES + 64 * 1024) {
    return jsonError("Ukuran foto maksimal 5 MB.", 413);
  }

  const form = await request.formData().catch(() => null);
  if (!form) return jsonError("Body harus form-data yang valid", 400);

  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("Berkas foto wajib diisi", 422);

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
    console.error("content upload:", uploadError);
    return jsonError("Gagal mengunggah foto.", 400);
  }

  const { data } = storage.storage.from(GALLERY_BUCKET).getPublicUrl(path);

  await logAudit({
    action: "content.image.upload",
    entity: "storage",
    entityId: path,
    metadata: { size: file.size, type: file.type },
  });

  // shortcut: unggahan yang tidak pernah dipakai di form tidak dibersihkan.
  // Tambah pembersih berkas yatim kalau kuota Storage jadi masalah.

  return jsonOk({ url: data.publicUrl }, 201);
}
