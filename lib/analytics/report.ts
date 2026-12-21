import {
  bucketKey,
  bucketKeys,
  bucketLabel,
  daysBetweenKeys,
  shiftKey,
  type Period,
} from "@/lib/admin/period";

import type { GaReportResponse } from "./ga4";
import { ANALYTICS_EVENTS, type AnalyticsEventName } from "./tracking";

export type GaSummary = {
  users: number;
  pageViews: number;
  sessions: number;
  avgSessionSeconds: number;
};

export type TopPage = { path: string; pageViews: number; users: number };
export type LabeledTotal = { label: string; value: number };
export type SeriesPoint = { label: string; value: number };

function toNumber(value: string | undefined): number {
  if (!value) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/** Ringkasan metrik utama; urutan metrik mengikuti query loader. */
export function parseSummary(res: GaReportResponse): GaSummary {
  const metrics = res.rows?.[0]?.metricValues ?? [];
  return {
    users: toNumber(metrics[0]?.value),
    pageViews: toNumber(metrics[1]?.value),
    sessions: toNumber(metrics[2]?.value),
    avgSessionSeconds: toNumber(metrics[3]?.value),
  };
}

/** Sepuluh halaman teratas: path, tampilan halaman, lalu pengunjung. */
export function parseTopPages(res: GaReportResponse): TopPage[] {
  return (res.rows ?? []).map((row) => ({
    path: row.dimensionValues?.[0]?.value ?? "",
    pageViews: toNumber(row.metricValues?.[0]?.value),
    users: toNumber(row.metricValues?.[1]?.value),
  }));
}

/** Total sesi per dimensi (channel/perangkat), nilai nol dibuang. */
export function parseDimensionTotals(
  res: GaReportResponse,
  label: (raw: string) => string,
): LabeledTotal[] {
  return (res.rows ?? [])
    .map((row) => ({
      label: label(row.dimensionValues?.[0]?.value ?? ""),
      value: toNumber(row.metricValues?.[0]?.value),
    }))
    .filter((item) => item.value > 0);
}

/** Total 24 jam (00–23) dari dimensi `hour`; jam tanpa data diisi 0. */
export function parseHourTotals(res: GaReportResponse): SeriesPoint[] {
  const totals = new Map<string, number>();
  for (let hour = 0; hour < 24; hour += 1) {
    totals.set(String(hour).padStart(2, "0"), 0);
  }

  for (const row of res.rows ?? []) {
    const raw = row.dimensionValues?.[0]?.value ?? "";
    const label = raw.length === 1 ? `0${raw}` : raw;
    if (!totals.has(label)) continue;
    totals.set(
      label,
      (totals.get(label) ?? 0) + toNumber(row.metricValues?.[0]?.value),
    );
  }

  return Array.from(totals, ([label, value]) => ({ label, value }));
}

/** Tren harian dari GA dijumlahkan ke bucket periode yang sama dengan dashboard. */
export function parseTrend(
  res: GaReportResponse,
  period: Period,
): { users: SeriesPoint[]; pageViews: SeriesPoint[] } {
  const keys = bucketKeys(period);
  const users = new Map(keys.map((key) => [key, 0]));
  const pageViews = new Map(keys.map((key) => [key, 0]));
  const datePattern = /^\d{8}$/;

  for (const row of res.rows ?? []) {
    const rawDate = row.dimensionValues?.[0]?.value ?? "";
    if (!datePattern.test(rawDate)) continue;

    const iso = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}T00:00:00+07:00`;
    const key = bucketKey(iso, period);
    if (!users.has(key)) continue;

    users.set(key, (users.get(key) ?? 0) + toNumber(row.metricValues?.[0]?.value));
    pageViews.set(
      key,
      (pageViews.get(key) ?? 0) + toNumber(row.metricValues?.[1]?.value),
    );
  }

  return {
    users: keys.map((key) => ({
      label: bucketLabel(key, period.bucket),
      value: users.get(key) ?? 0,
    })),
    pageViews: keys.map((key) => ({
      label: bucketLabel(key, period.bucket),
      value: pageViews.get(key) ?? 0,
    })),
  };
}

/** Rentang sepanjang periode ini yang tepat sebelum `startKey`. */
export function previousRange(
  startKey: string,
  endKey: string,
): { startKey: string; endKey: string } {
  const days = daysBetweenKeys(startKey, endKey) + 1;
  return {
    startKey: shiftKey(startKey, -days),
    endKey: shiftKey(startKey, -1),
  };
}

/** Persentase perubahan dibulatkan; null bila pembanding nol. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/** Teks delta siap tampil untuk hint kartu ringkasan. */
export function formatDelta(current: number, previous: number): string {
  const delta = percentChange(current, previous);
  if (delta === null) return "Belum ada pembanding";
  const arrow = delta >= 0 ? "▲" : "▼";
  return `${arrow} ${Math.abs(delta)}% vs periode sebelumnya`;
}

/** Format durasi sesi: "45 dtk", "1 mnt 20 dtk", atau "2 j 05 mnt". */
export function formatSessionDuration(seconds: number): string {
  const total =
    Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0;
  if (total < 60) return `${total} dtk`;

  if (total < 3600) {
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    return `${minutes} mnt ${rest} dtk`;
  }

  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return `${hours} j ${String(minutes).padStart(2, "0")} mnt`;
}

const countFormatter = new Intl.NumberFormat("id-ID");

/** Angka dengan pemisah ribuan Indonesia. */
export function formatCount(value: number): string {
  return countFormatter.format(Number.isFinite(value) ? value : 0);
}

const CHANNEL_LABELS: Record<string, string> = {
  Direct: "Langsung",
  "Organic Search": "Pencarian organik",
  "Organic Social": "Media sosial",
  "Paid Social": "Media sosial",
  "Paid Search": "Iklan pencarian",
  Referral: "Rujukan",
  Email: "Email",
  Display: "Display",
  Unassigned: "Lainnya",
};

/** Terjemahkan nama channel GA4; nilai tak dikenal ditampilkan apa adanya. */
export function channelLabel(raw: string): string {
  return CHANNEL_LABELS[raw] ?? raw;
}

const DEVICE_LABELS: Record<string, string> = {
  mobile: "Ponsel",
  desktop: "Komputer",
  tablet: "Tablet",
};

/** Terjemahkan kategori perangkat GA4; nilai tak dikenal tampil apa adanya. */
export function deviceLabel(raw: string): string {
  return DEVICE_LABELS[raw.toLowerCase()] ?? raw;
}

/** Label grafik untuk event GA4; event tak dikenal tampil apa adanya. */
export function eventLabel(raw: string): string {
  return ANALYTICS_EVENTS[raw as AnalyticsEventName] ?? raw;
}

/** Label halaman masuk; nilai bawaan GA `(not set)` diterjemahkan. */
export function landingPageLabel(raw: string): string {
  return raw === "" || raw === "(not set)" ? "Tidak diketahui" : raw;
}
