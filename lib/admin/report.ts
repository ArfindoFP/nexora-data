import type { InvoiceStatus } from "./types";

export const MONTH_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isMonthKey(value: string): boolean {
  return MONTH_KEY_PATTERN.test(value);
}

/** Awal dan akhir bulan (zona Asia/Jakarta) sebagai ISO untuk filter query. */
export function monthBounds(month: string): { startIso: string; endIso: string } {
  const [year, monthNumber] = month.split("-").map(Number);
  const nextYear = monthNumber === 12 ? year + 1 : year;
  const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1;

  return {
    startIso: new Date(`${month}-01T00:00:00+07:00`).toISOString(),
    endIso: new Date(
      `${nextYear}-${String(nextMonth).padStart(2, "0")}-01T00:00:00+07:00`,
    ).toISOString(),
  };
}

export function jakartaMonthKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";

  return `${year}-${month}`;
}

/** Pilihan bulan terakhir untuk filter laporan, terbaru lebih dulu. */
export function recentMonths(
  count: number,
  now: Date,
): Array<{ value: string; label: string }> {
  const [year, monthNumber] = jakartaMonthKey(now).split("-").map(Number);
  const label = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return Array.from({ length: count }, (_, offset) => {
    const date = new Date(Date.UTC(year, monthNumber - 1 - offset, 1));
    return {
      value: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`,
      label: label.format(date),
    };
  });
}

export function jakartaDateKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export type ReportInvoice = {
  invoiceNumber: string;
  issuedAt: string;
  status: InvoiceStatus;
  totalAmount: number;
  ticketNumber: string | null;
  customerName: string | null;
  technicianName: string | null;
  items: Array<{
    quantity: number;
    unitPrice?: number;
    sparepartId: string | null;
    /** Modal per unit saat item dibuat; null untuk data sebelum migrasi 016. */
    unitCost: number | null;
  }>;
};

export type ReportLine = ReportInvoice & {
  cost: number | null;
  profit: number | null;
  serviceRevenue: number;
  sparepartRevenue: number;
  serviceProfit: number;
  sparepartProfit: number | null;
};

/**
 * Modal dibaca dari snapshot `invoice_items.unit_cost`. Bila ada item tanpa
 * snapshot (data lama), laba baris itu dibiarkan kosong, bukan ditebak dari
 * harga modal yang berlaku sekarang.
 *
 * Diskon dan PPh 21 dialokasikan proporsional ke jasa dan sparepart menurut
 * nilai bruto item, sehingga `serviceRevenue + sparepartRevenue` selalu sama
 * persis dengan `totalAmount` (netto) untuk invoice beritem.
 */
export function buildReportLines(invoices: ReportInvoice[]): ReportLine[] {
  return invoices.map((invoice) => {
    let cost: number | null = 0;
    let serviceGross = 0;
    let sparepartGross = 0;
    let sparepartCost: number | null = 0;

    for (const item of invoice.items) {
      const lineRevenue = (item.unitPrice ?? 0) * item.quantity;
      if (item.sparepartId === null) {
        serviceGross += lineRevenue;
      } else {
        sparepartGross += lineRevenue;
        if (item.unitCost === null) {
          sparepartCost = null;
        } else if (sparepartCost !== null) {
          sparepartCost += item.unitCost * item.quantity;
        }
      }

      if (item.unitCost === null) {
        cost = null;
      } else if (cost !== null) {
        cost += item.unitCost * item.quantity;
      }
    }

    // Diskon, PPh 21, dan pembulatan dialokasikan proporsional ke kategori item
    // agar Omzet Jasa + Omzet Part selalu sama dengan total invoice (netto).
    const grossTotal = serviceGross + sparepartGross;
    let serviceRevenue = 0;
    let sparepartRevenue = 0;
    if (grossTotal > 0) {
      serviceRevenue = Math.round(
        (invoice.totalAmount * serviceGross) / grossTotal,
      );
      sparepartRevenue = invoice.totalAmount - serviceRevenue;
    } else if (invoice.totalAmount > 0) {
      serviceRevenue = invoice.totalAmount;
    }

    const serviceProfit = serviceRevenue;
    const sparepartProfit =
      sparepartCost === null ? null : sparepartRevenue - sparepartCost;

    return {
      ...invoice,
      cost,
      profit: cost === null ? null : invoice.totalAmount - cost,
      serviceRevenue,
      sparepartRevenue,
      serviceProfit,
      sparepartProfit,
    };
  });
}

export function technicianSummary(
  orders: Array<{ technicianName: string | null; totalAmount: number }>,
): Array<{ name: string; orders: number; total: number }> {
  const map = new Map<string, { orders: number; total: number }>();

  for (const order of orders) {
    const name = order.technicianName ?? "Tanpa teknisi";
    const entry = map.get(name) ?? { orders: 0, total: 0 };
    entry.orders += 1;
    entry.total += order.totalAmount;
    map.set(name, entry);
  }

  return [...map.entries()]
    .map(([name, entry]) => ({ name, ...entry }))
    .sort((a, b) => b.total - a.total);
}

/** Teks yang diawali karakter ini bisa dieksekusi spreadsheet sebagai formula. */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function csvCell(value: string | number): string {
  // Angka negatif tetap numerik; hanya teks yang diberi apostrof.
  const text =
    typeof value === "string" && FORMULA_PREFIX.test(value)
      ? `'${value}`
      : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function reportToCsv(lines: ReportLine[]): string {
  const header = [
    "Nomor invoice",
    "Tanggal",
    "Tiket",
    "Pelanggan",
    "Teknisi",
    "Omzet",
    "Modal",
    "Laba kotor",
    "Omzet Jasa",
    "Omzet Part",
    "Laba Jasa",
    "Laba Part",
    "Status",
  ];
  const rows = lines.map((line) => [
    line.invoiceNumber,
    jakartaDateKey(line.issuedAt),
    line.ticketNumber ?? "",
    line.customerName ?? "",
    line.technicianName ?? "",
    line.totalAmount,
    line.cost ?? "",
    line.profit ?? "",
    line.serviceRevenue,
    line.sparepartRevenue,
    line.serviceProfit,
    line.sparepartProfit ?? "",
    line.status,
  ]);

  return [header, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
}
