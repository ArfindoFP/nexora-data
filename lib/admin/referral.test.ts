import { describe, expect, it } from "vitest";

import { referralDiscount, referralIsActive } from "./referral";

const base = {
  is_active: true,
  starts_at: "2026-12-01T00:00:00Z",
  ends_at: "2026-12-31T23:59:59Z",
  discount_type: "percent" as const,
  discount_value: 10,
};

describe("referralIsActive", () => {
  it("aktif di dalam masa aktif", () => {
    expect(referralIsActive(base, new Date("2026-12-10T00:00:00Z"))).toBe(true);
  });

  it("ditolak sebelum mulai, sesudah selesai, atau nonaktif", () => {
    expect(referralIsActive(base, new Date("2026-11-30T00:00:00Z"))).toBe(false);
    expect(referralIsActive(base, new Date("2027-01-01T00:00:00Z"))).toBe(false);
    expect(
      referralIsActive({ ...base, is_active: false }, new Date("2026-12-10T00:00:00Z")),
    ).toBe(false);
  });
});

describe("referralDiscount", () => {
  it("persen dibulatkan dan tidak melebihi subtotal", () => {
    expect(referralDiscount(250_000, base)).toBe(25_000);
    expect(referralDiscount(1_000, { ...base, discount_value: 150 })).toBe(1_000);
  });

  it("nominal dipotong ke subtotal", () => {
    expect(
      referralDiscount(200_000, { ...base, discount_type: "amount", discount_value: 50_000 }),
    ).toBe(50_000);
    expect(
      referralDiscount(30_000, { ...base, discount_type: "amount", discount_value: 50_000 }),
    ).toBe(30_000);
  });
});
