import type { Point } from "@/components/admin/charts";

import { serviceStatusLabels } from "./format";
import {
  bucketKey,
  bucketKeys,
  bucketLabel,
  type Bucket,
  type Period,
} from "./period";
import type { StaffRole } from "./types";

/**
 * Pembagian data Ringkasan per role. Owner mendapat keuangan lengkap; admin
 * hanya operasional plus ringkasan tagihan belum lunas; teknisi mengikuti RLS.
 */
export function overviewRoleAccess(role: StaffRole) {
  return {
    ownerFinance: role === "owner",
    invoices: role === "owner" || role === "admin",
    cancelApprovals: role === "owner",
    technicianScope: role === "teknisi",
  };
}

/**
 * Agregasi chart ringkasan. Semua fungsi di sini murni (tanpa Supabase)
 * supaya bisa diuji dan tidak menebak angka.
 */

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** Order dianggap aktif selama belum selesai, diambil, atau dibatalkan. */
export const ACTIVE_ORDER_STATUSES = [
  "masuk",
  "diagnosa",
  "menunggu_persetujuan",
  "dikerjakan",
  "menunggu_sparepart",
] as const;

export function isActiveOrderStatus(status: string): boolean {
  return (ACTIVE_ORDER_STATUSES as readonly string[]).includes(status);
}

function emptySeries(period: Period): Map<string, number> {
  return new Map(bucketKeys(period).map((key) => [key, 0]));
}

function seriesToPoints(series: Map<string, number>, bucket: Bucket): Point[] {
  return [...series.entries()].map(([key, value]) => ({
    label: bucketLabel(key, bucket),
    value,
  }));
}

export function countByBucket(dates: string[], period: Period): Point[] {
  const series = emptySeries(period);
  for (const iso of dates) {
    const key = bucketKey(iso, period);
    series.set(key, (series.get(key) ?? 0) + 1);
  }
  return seriesToPoints(series, period.bucket);
}

export function sumByBucket(
  rows: Array<{ iso: string; value: number }>,
  period: Period,
): Point[] {
  const series = emptySeries(period);
  for (const row of rows) {
    const key = bucketKey(row.iso, period);
    series.set(key, (series.get(key) ?? 0) + Number(row.value));
  }
  return seriesToPoints(series, period.bucket);
}

/** Membandingkan paruh kedua periode dengan paruh pertama. */
export function halfDelta(points: Point[]): number | null {
  if (points.length < 2) return null;
  const middle = Math.floor(points.length / 2);
  const sum = (list: Point[]) => list.reduce((total, point) => total + point.value, 0);
  const previous = sum(points.slice(0, middle));
  const current = sum(points.slice(middle));
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}

function averageByBucket(
  rows: Array<{ iso: string; value: number }>,
  period: Period,
): Point[] {
  const totals = new Map<string, { sum: number; count: number }>();
  for (const row of rows) {
    const key = bucketKey(row.iso, period);
    const entry = totals.get(key) ?? { sum: 0, count: 0 };
    entry.sum += row.value;
    entry.count += 1;
    totals.set(key, entry);
  }
  return [...totals.entries()]
    .sort(
      ([a], [b]) =>
        bucketKeys(period).indexOf(a) - bucketKeys(period).indexOf(b),
    )
    .map(([key, entry]) => ({
      label: bucketLabel(key, period.bucket),
      value: Math.round((entry.sum / entry.count) * 10) / 10,
    }));
}

export function turnaroundDays(
  orders: Array<{ created_at: string; completed_at: string | null }>,
  period: Period,
): Point[] {
  const rows = orders.flatMap((order) => {
    if (!order.completed_at) return [];
    const days =
      (Date.parse(order.completed_at) - Date.parse(order.created_at)) / DAY_MS;
    if (!Number.isFinite(days) || days < 0) return [];
    return [{ iso: order.completed_at, value: days }];
  });
  return averageByBucket(rows, period);
}

function percentByBucket(
  rows: Array<{ iso: string; numerator: number; denominator: number }>,
  period: Period,
): Point[] {
  const totals = new Map<string, { numerator: number; denominator: number }>();
  for (const row of rows) {
    const key = bucketKey(row.iso, period);
    const entry = totals.get(key) ?? { numerator: 0, denominator: 0 };
    entry.numerator += row.numerator;
    entry.denominator += row.denominator;
    totals.set(key, entry);
  }
  const order = bucketKeys(period);
  return [...totals.entries()]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([key, entry]) => ({
      label: bucketLabel(key, period.bucket),
      value:
        entry.denominator > 0
          ? Math.round((entry.numerator / entry.denominator) * 100)
          : 0,
    }));
}

export function latePercent(
  orders: Array<{ completed_at: string | null; estimated_finish_at: string | null }>,
  period: Period,
): Point[] {
  const rows = orders.flatMap((order) => {
    if (!order.completed_at || !order.estimated_finish_at) return [];
    const late = Date.parse(order.completed_at) > Date.parse(order.estimated_finish_at);
    return [{ iso: order.completed_at, numerator: late ? 1 : 0, denominator: 1 }];
  });
  return percentByBucket(rows, period);
}

const FUNNEL_STAGES = [
  "diagnosa",
  "menunggu_persetujuan",
  "dikerjakan",
  "menunggu_sparepart",
  "selesai",
  "diambil",
] as const;

type HistoryRow = {
  order_id: string;
  to_status: string;
  created_at: string;
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }
  return sorted[middle];
}

export function funnelStages(
  history: HistoryRow[],
  orderCreated: Map<string, string>,
  minSample = 5,
): Array<{ label: string; value: number; hint: string }> {
  const byOrder = new Map<string, Map<string, number>>();
  for (const row of history) {
    const stageMap = byOrder.get(row.order_id) ?? new Map<string, number>();
    const at = Date.parse(row.created_at);
    const current = stageMap.get(row.to_status);
    if (!current || at < current) stageMap.set(row.to_status, at);
    byOrder.set(row.order_id, stageMap);
  }

  const durations = new Map<string, number[]>();
  for (const [orderId, stages] of byOrder) {
    const createdIso = orderCreated.get(orderId);
    if (!createdIso) continue;
    let previous = Date.parse(createdIso);
    for (const stage of FUNNEL_STAGES) {
      const at = stages.get(stage);
      if (!at) continue;
      const hours = (at - previous) / HOUR_MS;
      if (hours >= 0) {
        const list = durations.get(stage) ?? [];
        list.push(hours);
        durations.set(stage, list);
      }
      previous = at;
    }
  }

  return FUNNEL_STAGES.flatMap((stage) => {
    const values = durations.get(stage) ?? [];
    if (values.length < minSample) return [];
    return [
      {
        label: serviceStatusLabels[stage],
        value: Math.round(median(values) * 10) / 10,
        hint: `${values.length} order`,
      },
    ];
  });
}

const AGING_BUCKETS = [
  { label: "0-7 hari", max: 7 },
  { label: "8-14 hari", max: 14 },
  { label: "15-30 hari", max: 30 },
  { label: "Di atas 30 hari", max: Infinity },
] as const;

export function agingBuckets(
  invoices: Array<{ issued_at: string; total_amount: number; paid_amount: number }>,
  now: Date,
): Array<{ label: string; value: number; hint: string }> {
  const totals = AGING_BUCKETS.map(() => ({ value: 0, count: 0 }));

  for (const invoice of invoices) {
    const remaining = Number(invoice.total_amount) - Number(invoice.paid_amount);
    if (remaining <= 0) continue;
    const age = Math.floor((now.getTime() - Date.parse(invoice.issued_at)) / DAY_MS);
    const index = AGING_BUCKETS.findIndex((bucket) => age <= bucket.max);
    const target = totals[index === -1 ? totals.length - 1 : index];
    target.value += remaining;
    target.count += 1;
  }

  return AGING_BUCKETS.map((bucket, index) => ({
    label: bucket.label,
    value: totals[index].value,
    hint: `${totals[index].count} invoice`,
  }));
}

const METHOD_LABELS: Record<string, string> = {
  datang: "Datang",
  panggil: "Panggil",
  jemput: "Jemput",
};

export function conversionByMethod(
  bookings: Array<{ method: string; order_id: string | null; status: string }>,
): Array<{ label: string; value: number; hint: string }> {
  return ["datang", "panggil", "jemput"]
    .map((method) => {
      const rows = bookings.filter(
        (booking) => booking.method === method && booking.status !== "dibatalkan",
      );
      const converted = rows.filter((booking) => booking.order_id !== null).length;
      return {
        label: METHOD_LABELS[method],
        value: rows.length > 0 ? Math.round((converted / rows.length) * 100) : 0,
        hint: `${converted}/${rows.length} jadi order`,
      };
    })
    .filter((row) => !row.hint.startsWith("0/0"));
}

export function topStockUsage(
  rows: Array<{ quantity: number; sparepart: { name: string; sku: string } | null }>,
  limit = 5,
): Array<{ label: string; value: number; hint: string }> {
  const totals = new Map<string, { value: number; sku: string }>();
  for (const row of rows) {
    if (!row.sparepart) continue;
    const entry = totals.get(row.sparepart.name) ?? {
      value: 0,
      sku: row.sparepart.sku,
    };
    entry.value += Math.abs(Number(row.quantity));
    totals.set(row.sparepart.name, entry);
  }

  return [...totals.entries()]
    .map(([label, entry]) => ({ label, value: entry.value, hint: entry.sku }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

export function technicianLoad(
  orders: Array<{ assigned_technician_id: string | null }>,
  names: Map<string, string>,
): Array<{ label: string; value: number }> {
  const totals = new Map<string, number>();
  for (const order of orders) {
    if (!order.assigned_technician_id) continue;
    const name = names.get(order.assigned_technician_id) ?? "Tanpa nama";
    totals.set(name, (totals.get(name) ?? 0) + 1);
  }
  return [...totals.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);
}
