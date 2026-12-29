import { describe, expect, it } from "vitest";

import {
  buildReportLines,
  isMonthKey,
  monthBounds,
  reportToCsv,
  reportYearOptions,
  resolveReportMonth,
  technicianSummary,
  type ReportInvoice,
} from "./report";

const baseInvoice: ReportInvoice = {
  invoiceNumber: "INV-2611-001",
  issuedAt: "2026-11-14T05:00:00.000Z",
  status: "lunas",
  totalAmount: 500_000,
  ticketNumber: "NXD-2611-001-K9M4",
  customerName: "Budi, Santoso",
  technicianName: "Andi",
  items: [
    { quantity: 2, unitPrice: 150_000, sparepartId: "part-1", unitCost: 100_000 },
    { quantity: 1, unitPrice: 200_000, sparepartId: null, unitCost: 0 },
  ],
};

describe("monthBounds", () => {
  it("menutup akhir Desember ke Januari tahun berikutnya", () => {
    const bounds = monthBounds("2026-12");
    expect(bounds.startIso).toBe("2026-11-30T17:00:00.000Z");
    expect(bounds.endIso).toBe("2026-12-31T17:00:00.000Z");
  });

  it("memakai batas zona Asia/Jakarta (+07:00)", () => {
    const bounds = monthBounds("2026-01");
    expect(bounds.startIso).toBe("2025-12-31T17:00:00.000Z");
    expect(bounds.endIso).toBe("2026-01-31T17:00:00.000Z");
  });

  it("memvalidasi format bulan", () => {
    expect(isMonthKey("2026-11")).toBe(true);
    expect(isMonthKey("2026-13")).toBe(false);
    expect(isMonthKey("2026-1")).toBe(false);
  });
});

describe("resolveReportMonth", () => {
  const now = new Date("2026-02-10T05:00:00.000Z");

  it("mempertahankan bulan valid di masa lalu", () => {
    expect(resolveReportMonth("2025-12", now)).toBe("2025-12");
  });

  it("jatuh ke bulan berjalan untuk nilai kosong, rusak, atau masa depan", () => {
    expect(resolveReportMonth(undefined, now)).toBe("2026-02");
    expect(resolveReportMonth("2026-13", now)).toBe("2026-02");
    expect(resolveReportMonth("2026-03", now)).toBe("2026-02");
  });
});

describe("reportYearOptions", () => {
  it("mencakup tahun data sampai tahun berjalan, terbaru dulu", () => {
    expect(
      reportYearOptions([2024], new Date("2026-02-10T05:00:00.000Z")),
    ).toEqual([2026, 2025, 2024]);
  });

  it("mengabaikan tahun masa depan dan menjamin tahun berjalan ada", () => {
    expect(
      reportYearOptions([2027, 2025], new Date("2026-02-10T05:00:00.000Z")),
    ).toEqual([2026, 2025]);
    expect(
      reportYearOptions([], new Date("2026-02-10T05:00:00.000Z")),
    ).toEqual([2026]);
  });
});

describe("buildReportLines", () => {
  it("memakai snapshot modal saat item dibuat", () => {
    const [line] = buildReportLines([baseInvoice]);
    expect(line.cost).toBe(200_000);
    expect(line.profit).toBe(300_000);
    expect(line.serviceRevenue).toBe(200_000);
    expect(line.serviceProfit).toBe(200_000);
    expect(line.sparepartRevenue).toBe(300_000);
    expect(line.sparepartProfit).toBe(100_000);
  });

  it("membiarkan modal kosong bila snapshot tidak ada", () => {
    const [line] = buildReportLines([
      {
        ...baseInvoice,
        items: [{ quantity: 1, unitPrice: 150_000, sparepartId: "part-1", unitCost: null }],
      },
    ]);
    expect(line.cost).toBeNull();
    expect(line.profit).toBeNull();
    expect(line.sparepartProfit).toBeNull();
  });

  it("mengalokasikan diskon proporsional ke jasa dan sparepart", () => {
    const [line] = buildReportLines([
      { ...baseInvoice, totalAmount: 450_000 },
    ]);
    expect(line.serviceRevenue).toBe(180_000);
    expect(line.sparepartRevenue).toBe(270_000);
    expect(line.serviceProfit).toBe(180_000);
    expect(line.sparepartProfit).toBe(70_000);
    expect(line.profit).toBe(250_000);
  });

  it("mengalokasikan PPh 21 proporsional ke jasa dan sparepart", () => {
    const [line] = buildReportLines([
      { ...baseInvoice, totalAmount: 438_750 },
    ]);
    expect(line.serviceRevenue).toBe(175_500);
    expect(line.sparepartRevenue).toBe(263_250);
    expect(line.serviceProfit).toBe(175_500);
    expect(line.sparepartProfit).toBe(63_250);
    expect(line.profit).toBe(238_750);
  });

  it("menjaga jumlah alokasi persis totalAmount saat pembulatan", () => {
    const [line] = buildReportLines([
      {
        ...baseInvoice,
        totalAmount: 100_000,
        items: [
          { quantity: 1, unitPrice: 100_000, sparepartId: null, unitCost: 0 },
          { quantity: 1, unitPrice: 200_000, sparepartId: "part-1", unitCost: 50_000 },
        ],
      },
    ]);
    expect(line.serviceRevenue).toBe(33_333);
    expect(line.sparepartRevenue).toBe(66_667);
    expect(line.serviceRevenue + line.sparepartRevenue).toBe(100_000);
  });

  it("jatuh kembali ke jasa bila item tidak punya harga", () => {
    const [line] = buildReportLines([
      { ...baseInvoice, totalAmount: 250_000, items: [] },
    ]);
    expect(line.serviceRevenue).toBe(250_000);
    expect(line.sparepartRevenue).toBe(0);
    expect(line.sparepartProfit).toBe(0);
  });
});

describe("technicianSummary", () => {
  it("mengelompokkan order selesai per teknisi", () => {
    const summary = technicianSummary([
      { technicianName: "Andi", totalAmount: 300_000 },
      { technicianName: "Andi", totalAmount: 200_000 },
      { technicianName: "Sari", totalAmount: 400_000 },
      { technicianName: null, totalAmount: 50_000 },
    ]);

    expect(summary).toEqual([
      { name: "Andi", orders: 2, total: 500_000 },
      { name: "Sari", orders: 1, total: 400_000 },
      { name: "Tanpa teknisi", orders: 1, total: 50_000 },
    ]);
  });
});

describe("reportToCsv", () => {
  it("mengutip sel yang mengandung koma dan menulis header", () => {
    const csv = reportToCsv(buildReportLines([baseInvoice]));
    const [header, row] = csv.split("\r\n");
    expect(header).toBe(
      "Nomor invoice,Tanggal,Tiket,Pelanggan,Teknisi,Omzet,Modal,Laba kotor,Omzet Jasa,Omzet Part,Laba Jasa,Laba Part,Status",
    );
    expect(row).toContain('"Budi, Santoso"');
    expect(row.startsWith("INV-2611-001,2026-11-14,")).toBe(true);
    expect(row).toContain(",500000,200000,300000,200000,300000,200000,100000,lunas");
  });

  it("menetralisir teks pelanggan yang bisa ditafsirkan sebagai formula", () => {
    const csv = reportToCsv(
      buildReportLines([{ ...baseInvoice, customerName: "=1+1" }]),
    );
    expect(csv.split("\r\n")[1]).toContain("'=1+1");
  });

  it("membiarkan angka negatif tetap numerik", () => {
    const csv = reportToCsv(
      buildReportLines([{ ...baseInvoice, totalAmount: -50_000 }]),
    );
    expect(csv.split("\r\n")[1]).toContain(",-50000,");
  });

  it("mengosongkan modal dan laba bila belum tercatat", () => {
    const csv = reportToCsv(
      buildReportLines([
        {
          ...baseInvoice,
          items: [{ quantity: 1, unitPrice: 150_000, sparepartId: "part-1", unitCost: null }],
        },
      ]),
    );
    expect(csv.split("\r\n")[1].endsWith(",lunas")).toBe(true);
    expect(csv).toContain("NXD-2611-001-K9M4");
  });
});
