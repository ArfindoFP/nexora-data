import { expect, it } from "vitest";

import {
  agingBuckets,
  conversionByMethod,
  countByBucket,
  funnelStages,
  halfDelta,
  isActiveOrderStatus,
  latePercent,
  overviewRoleAccess,
  sumByBucket,
  technicianLoad,
  topStockUsage,
  turnaroundDays,
} from "./overview";
import { resolvePeriod } from "./period";

const now = new Date("2026-12-09T03:00:00Z");
const p7 = resolvePeriod({ periode: "7" }, now);

it("countByBucket menghitung per hari Jakarta", () => {
  const points = countByBucket(
    ["2026-12-09T01:00:00Z", "2026-12-09T02:00:00Z", "2026-12-08T16:30:00Z"],
    p7,
  );
  expect(points.find((x) => x.label === "9 Des")?.value).toBe(2);
  expect(points.find((x) => x.label === "8 Des")?.value).toBe(1);
  expect(points).toHaveLength(7);
});

it("turnaround rata-rata hari", () => {
  const points = turnaroundDays(
    [
      { created_at: "2026-12-01T02:00:00Z", completed_at: "2026-12-05T02:00:00Z" },
      { created_at: "2026-12-03T02:00:00Z", completed_at: "2026-12-05T02:00:00Z" },
      { created_at: "2026-12-01T02:00:00Z", completed_at: null },
    ],
    p7,
  );
  expect(points).toHaveLength(1);
  expect(points[0].value).toBe(3);
});

it("SLA telat menghitung persen", () => {
  const points = latePercent(
    [
      { completed_at: "2026-12-08T05:00:00Z", estimated_finish_at: "2026-12-08T02:00:00Z" },
      { completed_at: "2026-12-08T01:00:00Z", estimated_finish_at: "2026-12-08T02:00:00Z" },
      { completed_at: null, estimated_finish_at: "2026-12-08T02:00:00Z" },
    ],
    p7,
  );
  expect(points).toHaveLength(1);
  expect(points[0].value).toBe(50);
});

it("funnel median jam dan sampel minimum", () => {
  const created = new Map([
    ["a", "2026-12-01T00:00:00Z"],
    ["b", "2026-12-01T00:00:00Z"],
    ["c", "2026-12-01T00:00:00Z"],
  ]);
  const history = ["a", "b", "c"].map((id) => ({
    order_id: id,
    to_status: "diagnosa",
    created_at: "2026-12-01T02:00:00Z",
  }));
  expect(funnelStages(history, created)).toEqual([]);
  const stages = funnelStages(history, created, 3);
  expect(stages).toHaveLength(1);
  expect(stages[0]).toMatchObject({ label: "Diagnosa", value: 2, hint: "3 order" });
});

it("aging piutang melewati 30 hari", () => {
  const buckets = agingBuckets(
    [{ issued_at: "2026-10-20T00:00:00Z", total_amount: 500000, paid_amount: 0 }],
    now,
  );
  expect(buckets.find((b) => b.label === "Di atas 30 hari")).toMatchObject({
    value: 500000,
    hint: "1 invoice",
  });
});

it("aging mengabaikan invoice lunas", () => {
  const buckets = agingBuckets(
    [{ issued_at: "2026-12-08T00:00:00Z", total_amount: 200000, paid_amount: 200000 }],
    now,
  );
  expect(buckets.every((b) => b.value === 0)).toBe(true);
});

it("konversi booking per metode", () => {
  const rows = conversionByMethod([
    { method: "datang", order_id: "x", status: "baru" },
    { method: "datang", order_id: "y", status: "dikonfirmasi" },
    { method: "datang", order_id: "z", status: "dijadwalkan" },
    { method: "datang", order_id: null, status: "baru" },
    { method: "panggil", order_id: null, status: "baru" },
  ]);
  expect(rows[0]).toMatchObject({ label: "Datang", value: 75, hint: "3/4 jadi order" });
  expect(rows[1].value).toBe(0);
});

it("booking dibatalkan tidak dihitung konversi", () => {
  const rows = conversionByMethod([
    { method: "datang", order_id: "x", status: "dibatalkan" },
    { method: "datang", order_id: "y", status: "baru" },
  ]);
  expect(rows[0]).toMatchObject({ value: 100, hint: "1/1 jadi order" });
});

it("topStockUsage urut desc dan potong", () => {
  const rows = Array.from({ length: 7 }, (_, index) => ({
    quantity: index + 1,
    sparepart: { name: `Part ${index}`, sku: `S${index}` },
  }));
  expect(topStockUsage(rows)).toHaveLength(5);
  expect(topStockUsage(rows)[0]).toMatchObject({ label: "Part 6", hint: "S6" });
});

it("technicianLoad mengabaikan null", () => {
  const rows = technicianLoad(
    [{ assigned_technician_id: "u1" }, { assigned_technician_id: null }],
    new Map([["u1", "Budi"]]),
  );
  expect(rows).toEqual([{ label: "Budi", value: 1 }]);
});

it("status aktif hanya yang belum selesai atau dibatalkan", () => {
  expect(isActiveOrderStatus("masuk")).toBe(true);
  expect(isActiveOrderStatus("menunggu_sparepart")).toBe(true);
  expect(isActiveOrderStatus("selesai")).toBe(false);
  expect(isActiveOrderStatus("diambil")).toBe(false);
  expect(isActiveOrderStatus("batal")).toBe(false);
});

it("sumByBucket menjumlah dan halfDelta membandingkan paruh", () => {
  const points = sumByBucket(
    [
      { iso: "2026-12-09T01:00:00Z", value: 100 },
      { iso: "2026-12-09T02:00:00Z", value: 50 },
    ],
    p7,
  );
  expect(points.find((x) => x.label === "9 Des")?.value).toBe(150);
  expect(halfDelta([{ label: "a", value: 10 }, { label: "b", value: 20 }])).toBe(100);
  expect(halfDelta([{ label: "a", value: 0 }, { label: "b", value: 10 }])).toBeNull();
});

it("overviewRoleAccess memisahkan keuangan owner dari role lain", () => {
  expect(overviewRoleAccess("owner")).toEqual({
    ownerFinance: true,
    invoices: true,
    cancelApprovals: true,
    technicianScope: false,
  });
  expect(overviewRoleAccess("admin")).toEqual({
    ownerFinance: false,
    invoices: true,
    cancelApprovals: false,
    technicianScope: false,
  });
  expect(overviewRoleAccess("teknisi")).toEqual({
    ownerFinance: false,
    invoices: false,
    cancelApprovals: false,
    technicianScope: true,
  });
});
