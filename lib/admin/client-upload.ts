import { validateAttachment } from "@/lib/admin/attachments";

export type UploadImageResult =
  | { ok: true; url: string }
  | { ok: false; message: string };

/** Unggah gambar admin ke endpoint yang mengembalikan `{ data: { url } }`. */
export async function uploadAdminImage(
  endpoint: string,
  file: File,
): Promise<UploadImageResult> {
  const invalid = validateAttachment(file);
  if (invalid) return { ok: false, message: invalid };

  const body = new FormData();
  body.append("file", file);

  try {
    const response = await fetch(endpoint, { method: "POST", body });
    const payload = (await response.json().catch(() => null)) as
      | { data?: { url?: string }; error?: { message?: string } }
      | null;

    if (!response.ok || !payload?.data?.url) {
      return {
        ok: false,
        message: payload?.error?.message ?? "Gagal mengunggah foto.",
      };
    }

    return { ok: true, url: payload.data.url };
  } catch {
    return { ok: false, message: "Gagal menghubungi server. Coba lagi." };
  }
}

/** Hapus unggahan baru bila simpan database gagal (best-effort). */
export async function rollbackAdminImage(
  endpoint: string,
  url: string,
): Promise<void> {
  try {
    const response = await fetch(endpoint, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (!response.ok) {
      console.error("rollback unggahan gagal:", response.status);
    }
  } catch (error) {
    console.error("rollback unggahan gagal:", error);
  }
}
