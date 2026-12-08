import type { Referral } from "./types";

type ReferralWindow = Pick<
  Referral,
  "is_active" | "starts_at" | "ends_at" | "discount_type" | "discount_value"
>;

/** Berlaku bila aktif dan `now()` di dalam rentang masa aktif (inklusif awal). */
export function referralIsActive(
  referral: ReferralWindow,
  now: Date = new Date(),
): boolean {
  if (!referral.is_active) return false;
  const time = now.getTime();
  if (referral.starts_at && new Date(referral.starts_at).getTime() > time) {
    return false;
  }
  if (referral.ends_at && new Date(referral.ends_at).getTime() <= time) {
    return false;
  }
  return true;
}

/** Diskon referral, tidak pernah melebihi subtotal invoice. */
export function referralDiscount(
  subtotal: number,
  referral: ReferralWindow,
): number {
  if (subtotal <= 0) return 0;
  const value =
    referral.discount_type === "percent"
      ? Math.round((subtotal * referral.discount_value) / 100)
      : referral.discount_value;
  return Math.min(subtotal, Math.max(0, value));
}
