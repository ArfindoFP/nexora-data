/** Langkah antar-kartu marquee: kartu 22rem (352px) + gap 1rem (16px). */
export const MARQUEE_CARD_STEP = 368;

/**
 * Salinan per baris agar satu paruh track selalu lebih lebar dari mask-nya.
 * Tanpa ini, track yang lebih pendek dari layar menyisakan ruang kosong di loop.
 */
export function marqueeCopies(rowLength: number, viewportWidth: number): number {
  if (rowLength <= 0 || viewportWidth <= 0) return 1;
  return Math.min(
    8,
    Math.max(1, Math.ceil(viewportWidth / (rowLength * MARQUEE_CARD_STEP))),
  );
}

/** Durasi ±73px/s dengan lantai 20 detik supaya tidak terasa terburu-buru. */
export function marqueeDuration(halfCards: number): string {
  return `${Math.max(20, Math.round(Math.max(1, halfCards) * 5))}s`;
}
