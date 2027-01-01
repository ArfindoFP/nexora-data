/**
 * CCTV keamanan: pantau rate_limits untuk deteksi serangan
 * (brute force login, spam form, prober tiket/garansi).
 */

export type AlertType =
  | "brute_force_login"
  | "failed_login_spike"
  | "booking_spam"
  | "testimonial_spam"
  | "status_probe"
  | "warranty_probe"
  | "telegram_claim_abuse";

export type SecurityAlert = {
  type: AlertType;
  key: string;
  count: number;
  ip?: string;
  severity: "high";
};

type Threshold = { prefix: string; limit: number; type: AlertType };

const THRESHOLDS: readonly Threshold[] = [
  { prefix: "admin-login:", limit: 8, type: "brute_force_login" },
  { prefix: "admin-login-fail:", limit: 5, type: "failed_login_spike" },
  { prefix: "booking:ip:", limit: 5, type: "booking_spam" },
  { prefix: "testimonial:ip:", limit: 5, type: "testimonial_spam" },
  { prefix: "status:ip:", limit: 15, type: "status_probe" },
  { prefix: "warranty:ip:", limit: 15, type: "warranty_probe" },
  { prefix: "telegram-claim:", limit: 5, type: "telegram_claim_abuse" },
];

type RateLimitRow = { key: string; count: number; reset_at: Date };

/** Parse IP dari key (format `prefix:ip:...` atau `prefix:id`). */
function extractIp(key: string): string | undefined {
  const parts = key.split(":");
  // admin-login:<ip>, booking:ip:<ip>, dll
  if (parts.length >= 2 && parts[1] !== "ip") return parts[1];
  if (parts.length >= 3 && parts[1] === "ip") return parts[2];
  return undefined;
}

/**
 * Analisis semua rate limit key yang mencurigakan.
 * @param rows key dari `rate_limits` yang masih berlaku (reset_at > now)
 */
export function detectSuspicious(rows: RateLimitRow[]): SecurityAlert[] {
  const alerts: SecurityAlert[] = [];

  for (const { key, count } of rows) {
    for (const { prefix, limit, type } of THRESHOLDS) {
      if (key.startsWith(prefix) && count >= limit) {
        alerts.push({
          type,
          key,
          count,
          ip: extractIp(key),
          severity: "high",
        });
        break; // satu key hanya 1 alert type
      }
    }
  }

  return alerts;
}

/** Label alert untuk log/email. */
export function alertLabel(type: AlertType): string {
  const labels: Record<AlertType, string> = {
    brute_force_login: "Brute force login admin",
    failed_login_spike: "Login admin gagal berulang",
    booking_spam: "Spam form booking",
    testimonial_spam: "Spam testimoni",
    status_probe: "Prober cek status",
    warranty_probe: "Prober garansi",
    telegram_claim_abuse: "Abuse klaim Telegram",
  };
  return labels[type];
}

/** Deskripsi singkat per jenis alert. */
export function alertDescription(type: AlertType): string {
  const descriptions: Record<AlertType, string> = {
    brute_force_login: "Seseorang mencoba menebak password login admin berkali-kali.",
    failed_login_spike: "Banyak percobaan login admin gagal dari IP yang sama dalam waktu singkat.",
    booking_spam: "IP ini mengirim form booking berulang kali melebihi batas wajar.",
    testimonial_spam: "IP ini mengirim testimoni berulang kali melebihi batas wajar.",
    status_probe: "IP ini mencoba mencari nomor tiket valid dengan menebak-nebak berulang kali.",
    warranty_probe: "IP ini mencoba mencari kode garansi valid dengan menebak-nebak berulang kali.",
    telegram_claim_abuse: "Seseorang mencoba klaim binding Telegram berulang kali dengan kode yang salah.",
  };
  return descriptions[type];
}
