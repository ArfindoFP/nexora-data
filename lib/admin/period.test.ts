import { expect, it } from "vitest";

import { bucketKey, bucketKeys, bucketLabel, resolvePeriod } from "./period";

const now = new Date("2026-12-09T03:00:00Z");

it("default 30 hari, bucket harian", () => {
  const period = resolvePeriod({}, now);
  expect(period.days).toBe(30);
  expect(period.bucket).toBe("hari");
  expect(bucketKeys(period)).toHaveLength(30);
});

it("periode tidak dikenal jatuh ke 30", () => {
  expect(resolvePeriod({ periode: "abc" }, now).days).toBe(30);
  expect(resolvePeriod({ periode: "1095" }, now).days).toBe(1095);
  expect(resolvePeriod({ periode: "1095" }, now).bucket).toBe("bulan");
  expect(resolvePeriod({ periode: "180" }, now).bucket).toBe("minggu");
  expect(resolvePeriod({ periode: "365" }, now).bucket).toBe("bulan");
});

it("custom tidak valid jatuh ke 30", () => {
  expect(resolvePeriod({ dari: "2026-03-01", sampai: "2026-01-01" }, now).days).toBe(30);
  expect(resolvePeriod({ dari: "2022-01-01", sampai: "2026-12-01" }, now).days).toBe(30);
  expect(resolvePeriod({ dari: "2026-01-01" }, now).days).toBe(30);
  expect(resolvePeriod({ dari: "bukan-tanggal", sampai: "2026-12-01" }, now).days).toBe(30);
});

it("tanggal kalender mustahil ditolak", () => {
  expect(resolvePeriod({ dari: "2026-02-31", sampai: "2026-03-05" }, now).days).toBe(30);
  expect(resolvePeriod({ dari: "2026-04-31", sampai: "2026-05-10" }, now).days).toBe(30);
  expect(resolvePeriod({ dari: "2026-04-10", sampai: "2026-04-31" }, now).days).toBe(30);
});

it("rentang historis memakai bulan terakhir pilihan", () => {
  const period = resolvePeriod({ dari: "2025-01-01", sampai: "2025-12-31" }, now);
  const keys = bucketKeys(period);
  expect(period.bucket).toBe("bulan");
  expect(keys.at(-1)).toBe("2025-12");
  expect(keys).not.toContain("2026-12");
});

it("custom sah memakai tanggal pilihan", () => {
  const period = resolvePeriod({ dari: "2026-11-01", sampai: "2026-11-30" }, now);
  expect(period.days).toBe(30);
  expect(period.startKey).toBe("2026-11-01");
  expect(period.endKey).toBe("2026-11-30");
});

it("tanggal 23:30 WIB tetap hari yang sama", () => {
  const period = resolvePeriod({ periode: "7" }, now);
  expect(bucketKey("2026-12-08T16:30:00Z", period)).toBe("2026-12-08");
});

it("label harian dan bulanan", () => {
  expect(bucketLabel("2026-12-09", "hari")).toBe("9 Des");
  expect(bucketLabel("2026-12", "bulan")).toBe("Des 2026");
  expect(bucketLabel("W1", "minggu")).toBe("Mgg 1");
});
