/** Hanya situs publik yang dilacak; area admin dan gerbang sambutan tidak. */
export function isTrackedPath(pathname: string): boolean {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return false;
  if (pathname === "/selamat-datang" || pathname.startsWith("/selamat-datang/")) {
    return false;
  }
  return true;
}

/** Nama event GA4 untuk aksi penting pengunjung; dipakai juga sebagai label grafik. */
export const ANALYTICS_EVENTS = {
  klik_whatsapp: "Klik WhatsApp",
  klik_telepon: "Klik telepon",
  klik_email: "Klik email",
  booking_terkirim: "Form booking terkirim",
  kontak_terkirim: "Form kontak dikirim",
} as const;

export type AnalyticsEventName = keyof typeof ANALYTICS_EVENTS;

/** Petakan tautan kontak ke nama event GA4; null bila bukan tautan kontak. */
export function eventNameFromHref(href: string): AnalyticsEventName | null {
  const value = href.trim().toLowerCase();
  if (!value) return null;
  if (value.startsWith("tel:")) return "klik_telepon";
  if (value.startsWith("mailto:")) return "klik_email";
  if (/^https?:\/\/(wa\.me|api\.whatsapp\.com)(\/|$|\?)/.test(value)) {
    return "klik_whatsapp";
  }
  return null;
}

/** Kirim event GA4 dari browser; aman dipanggil saat gtag belum termuat. */
export function trackEvent(
  name: AnalyticsEventName,
  params?: Record<string, string>,
): void {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag("event", name, params);
}
