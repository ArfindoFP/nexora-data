import { describe, expect, it } from "vitest";

import type { ReportLine } from "./report";
import {
  dailyRevenueProfit,
  invoicedVsCollected,
  serviceSparepartMix,
  technicianValueBars,
} from "./report-charts";

function line(overrides: Partial<ReportLine>): ReportLine {
  return {
    invoiceNumber: "INV-1",
    issuedAt: "2026-12-05T03:00:00.000Z",
    status: "lunas",
    totalAmount: 100_000,
    ticketNumber: null,
    customerName: null,
    technicianName: null,
    items: [],
    cost: 40_000,
    profit: 60_000,
    serviceRevenue: 100_000,
    sparepartRevenue: 0,
    serviceProfit: 100_000,
    sparepartProfit: 0,
    ...overrides,
  };
}

describe("dailyRevenueProfit", () => {
  it("menjumlah omzet dan laba per hari, mengabaikan laba yang belum diketahui", () => {
    const points = dailyRevenueProfit(
      [
        line({ issuedAt: "2026-12-05T03:00:00.000Z", totalAmount: 100_000, profit: 60_000 }),
        line({ issuedAt: "2026-12-05T04:00:00.000Z", totalAmount: 50_000, profit: null }),
        line({ issuedAt: "2026-12-07T04:00:00.000Z", totalAmount: 25_000, profit: 10_000 }),
      ],
      "2026-12",
      new Date("2026-12-10T05:00:00.000Z"),
    );

    expect(points).toHaveLength(10);
    expect(points[4]).toMatchObject({ label: "5 Des", revenue: 150_000, profit: 60_000 });
    expect(points[6]).toMatchObject({ label: "7 Des", revenue: 25_000, profit: 10_000 });
  });

  it("memotong bulan berjalan sampai hari ini dan bulan lampau penuh", () => {
    const now = new Date("2026-12-10T05:00:00.000Z");
    expect(dailyRevenueProfit([], "2026-12", now)).toHaveLength(10);
    expect(dailyRevenueProfit([], "2026-11", now)).toHaveLength(30);
    expect(dailyRevenueProfit([], "2027-01", now)).toEqual([]);
  });
});

describe("chart laporan lain", () => {
  it("memetakan komposisi dan arus kas", () => {
    expect(
      serviceSparepartMix({ serviceRevenue: 70, sparepartRevenue: 30 }),
    ).toEqual([
      { label: "Jasa", value: 70 },
      { label: "Sparepart", value: 30 },
    ]);
    expect(invoicedVsCollected({ invoiced: 100, collected: 80 })).toEqual([
      { label: "Omzet invoice", value: 100 },
      { label: "Kas diterima", value: 80 },
    ]);
  });

  it("mengurutkan nilai order teknisi dari terbesar", () => {
    expect(
      technicianValueBars([
        { name: "Budi", total: 200 },
        { name: "Sari", total: 500 },
      ]),
    ).toEqual([
      { label: "Sari", value: 500 },
      { label: "Budi", value: 200 },
    ]);
  });
});
