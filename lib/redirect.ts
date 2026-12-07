/**
 * Tujuan redirect internal yang aman untuk parameter `next` dari URL.
 * Hanya path lokal (`/x`) yang lolos; URL absolut dan protocol-relative
 * (`//evil`) ditolak agar pengguna tidak dibuang ke situs lain setelah
 * login/undangan. Karakter `\` ikut ditolak karena normalisasi WHATWG URL
 * memperlakukannya seperti `/`.
 */
export function safeNextPath(value: string | null, fallback: string): string {
  if (value && /^\/(?![/\\])/.test(value)) return value;
  return fallback;
}
