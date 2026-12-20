import { createHash, timingSafeEqual } from "node:crypto";

/** Bandingkan rahasia tanpa membocorkan panjang/isi lewat waktu respons. */
export function safeEqual(a: string, b: string): boolean {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}
