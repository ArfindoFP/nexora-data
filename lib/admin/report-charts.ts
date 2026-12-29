import type { Point } from "@/components/admin/charts";

import { jakartaDateKey, jakartaMonthKey, type ReportLine } from "./report";

export type DailyRevenueProfit = {
  label: string;
  revenue: number;
  profit: number;
};

/** Omzet dan laba kotor harian; bulan berjalan berhenti di hari ini. */
export function dailyRevenueProfit(
  lines: ReportLine[],
  month: string,
  now: Date,
): DailyRevenueProfit[] {
  const currentMonth = jakartaMonthKey(now);
  if (month > currentMonth) return [];

  const [year, monthNumber] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const maxDay =
    month === currentMonth
      ? Number(jakartaDateKey(now.toISOString()).slice(8, 10))
      : daysInMonth;

  const buckets = Array.from({ length: maxDay }, (_, index) => ({
    day: index + 1,
    revenue: 0,
    profit: 0,
  }));

  for (const line of lines) {
    const dateKey = jakartaDateKey(line.issuedAt);
    if (!dateKey.startsWith(`${month}-`)) continue;
    const bucket = buckets[Number(dateKey.slice(8, 10)) - 1];
    if (!bucket) continue;
    bucket.revenue += line.totalAmount;
    if (line.profit !== null) bucket.profit += line.profit;
  }

  const label = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

  return buckets.map((bucket) => ({
    label: label.format(new Date(Date.UTC(year, monthNumber - 1, bucket.day))),
    revenue: bucket.revenue,
    profit: bucket.profit,
  }));
}

export function serviceSparepartMix(data: {
  serviceRevenue: number;
  sparepartRevenue: number;
}): Point[] {
  return [
    { label: "Jasa", value: data.serviceRevenue },
    { label: "Sparepart", value: data.sparepartRevenue },
  ];
}

export function invoicedVsCollected(data: {
  invoiced: number;
  collected: number;
}): Point[] {
  return [
    { label: "Omzet invoice", value: data.invoiced },
    { label: "Kas diterima", value: data.collected },
  ];
}

export function technicianValueBars(
  technicians: Array<{ name: string; total: number }>,
): Point[] {
  return [...technicians]
    .sort((a, b) => b.total - a.total)
    .map((item) => ({ label: item.name, value: item.total }));
}
