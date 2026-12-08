/**
 * Logika foto laporan teknisi: pilih ukuran terbesar dari Telegram,
 * dedupe per file unik, batasi jumlah per order.
 */

import { MAX_ATTACHMENTS_PER_KIND } from "@/lib/admin/attachments";

export type TelegramPhotoSize = {
  file_id: string;
  file_unique_id: string;
  width: number;
  height: number;
};

export type PendingMedia = { fileId: string; uniqueId: string };

/** Ukuran terbesar (piksel) dari daftar photo Telegram, atau null. */
export function pickLargestPhoto(
  sizes: TelegramPhotoSize[] | undefined,
): TelegramPhotoSize | null {
  let best: TelegramPhotoSize | null = null;
  for (const size of sizes ?? []) {
    if (!size.file_id || !size.file_unique_id) continue;
    if (!best || size.width * size.height > best.width * best.height) {
      best = size;
    }
  }
  return best;
}

/**
 * Tambah foto ke antrean: tolak duplikat dan kelebihan kuota.
 * `added` false berarti daftar tidak berubah.
 */
export function addPendingMedia(
  list: PendingMedia[],
  item: PendingMedia,
): { list: PendingMedia[]; added: boolean } {
  if (!item.fileId || !item.uniqueId) return { list, added: false };
  if (list.some((media) => media.uniqueId === item.uniqueId)) {
    return { list, added: false };
  }
  if (list.length >= MAX_ATTACHMENTS_PER_KIND) return { list, added: false };
  return { list: [...list, item], added: true };
}
