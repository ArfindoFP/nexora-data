export const FALLBACK_CATEGORY_CODE = "LAIN";

/** Kode kategori valid 2–6 huruf kapital; selain itu memakai awalan LAIN. */
export function normalizeCategoryCode(value: string | null | undefined): string {
  const code = (value ?? "").trim().toUpperCase();
  return /^[A-Z]{2,6}$/.test(code) ? code : FALLBACK_CATEGORY_CODE;
}
