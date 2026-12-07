/** Baris awal dan batas maksimal satu tampilan daftar admin. */
export const LIST_PAGE_SIZE = 200;
// shortcut: satu tampilan berhenti di 5000 baris; ganti ke paginasi per halaman atau pencarian server bila data melebihi ini.
export const LIST_MAX_LIMIT = 5000;

/** Batas baris dari `?batas=`; nilai tidak valid kembali ke ukuran halaman. */
export function parseListLimit(raw: string | undefined): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(parsed)) return LIST_PAGE_SIZE;
  return Math.min(Math.max(parsed, LIST_PAGE_SIZE), LIST_MAX_LIMIT);
}

/** Batas berikutnya saat "Muat lagi" ditekan. */
export function nextListLimit(shown: number): number {
  return Math.min(shown + LIST_PAGE_SIZE, LIST_MAX_LIMIT);
}
