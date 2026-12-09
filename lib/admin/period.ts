import { jakartaDateKey, jakartaMonthKey } from "./report";

/**
 * Periode filter chart ringkasan. Semua batas tanggal memakai zona
 * Asia/Jakarta supaya order malam tidak jatuh ke hari berikutnya.
 */

export type Bucket = "hari" | "minggu" | "bulan";

export type Period = {
  start: Date;
  end: Date;
  /** Awal hari pertama, ISO, untuk filter `.gte`. */
  startIso: string;
  /** Awal hari setelah hari terakhir, ISO, untuk filter `.lt`. */
  endIso: string;
  startKey: string;
  endKey: string;
  days: number;
  bucket: Bucket;
  label: string;
};

export type PeriodParams = {
  periode?: string;
  dari?: string;
  sampai?: string;
};

const ALLOWED_DAYS = [7, 30, 90, 180, 365, 1095] as const;
const DEFAULT_DAYS = 30;
const MAX_DAYS = 1095;
const DAY_MS = 86_400_000;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

function dayKeyToUtcMidnight(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function shiftKey(key: string, deltaDays: number): string {
  const date = dayKeyToUtcMidnight(key);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return date.toISOString().slice(0, 10);
}

export function daysBetweenKeys(fromKey: string, toKey: string): number {
  return Math.round(
    (dayKeyToUtcMidnight(toKey).getTime() - dayKeyToUtcMidnight(fromKey).getTime()) /
      DAY_MS,
  );
}

function jakartaDayStart(key: string): Date {
  return new Date(`${key}T00:00:00+07:00`);
}

function pickBucket(days: number): Bucket {
  if (days <= 31) return "hari";
  if (days <= 180) return "minggu";
  return "bulan";
}

function pickLabel(days: number): string {
  if (days <= 31) return `${days} hari terakhir`;
  if (days <= 180) return `${Math.round(days / 7)} minggu terakhir`;
  return `${Math.round(days / 365)} tahun terakhir`;
}

function build(startKey: string, endKey: string, now: Date): Period {
  const days = daysBetweenKeys(startKey, endKey) + 1;
  return {
    start: jakartaDayStart(startKey),
    end: now,
    startIso: jakartaDayStart(startKey).toISOString(),
    endIso: jakartaDayStart(shiftKey(endKey, 1)).toISOString(),
    startKey,
    endKey,
    days,
    bucket: pickBucket(days),
    label: pickLabel(days),
  };
}

function parseCustom(params: PeriodParams, now: Date): Period | null {
  const { dari, sampai } = params;
  if (!dari || !sampai) return null;
  if (!DATE_KEY.test(dari) || !DATE_KEY.test(sampai)) return null;
  if (dari > sampai) return null;

  const days = daysBetweenKeys(dari, sampai) + 1;
  if (days < 1 || days > MAX_DAYS) return null;

  return build(dari, sampai, now);
}

export function resolvePeriod(params: PeriodParams, now: Date): Period {
  const custom = parseCustom(params, now);
  if (custom) return custom;

  const requested = Number(params.periode);
  const days = (ALLOWED_DAYS as readonly number[]).includes(requested)
    ? requested
    : DEFAULT_DAYS;
  const endKey = jakartaDateKey(now);
  const startKey = shiftKey(endKey, -(days - 1));

  return build(startKey, endKey, now);
}

export function bucketKeys(period: Period): string[] {
  if (period.bucket === "hari") {
    return Array.from({ length: period.days }, (_, index) =>
      shiftKey(period.startKey, index),
    );
  }

  if (period.bucket === "minggu") {
    const count = Math.ceil(period.days / 7);
    return Array.from({ length: count }, (_, index) => `W${index + 1}`);
  }

  const keys: string[] = [];
  const [startYear, startMonth] = jakartaMonthKey(period.start).split("-").map(Number);
  const [endYear, endMonth] = jakartaMonthKey(period.end).split("-").map(Number);
  let year = startYear;
  let month = startMonth;
  while (year < endYear || (year === endYear && month <= endMonth)) {
    keys.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return keys;
}

export function bucketKey(iso: string, period: Period): string {
  if (period.bucket === "bulan") {
    return jakartaMonthKey(new Date(iso));
  }

  const dayKey = jakartaDateKey(iso);
  if (period.bucket === "hari") return dayKey;

  const index = Math.floor(daysBetweenKeys(period.startKey, dayKey) / 7) + 1;
  const max = Math.ceil(period.days / 7);
  return `W${Math.min(Math.max(index, 1), max)}`;
}

export function bucketLabel(key: string, bucket: Bucket): string {
  if (bucket === "minggu") {
    return `Mgg ${key.replace("W", "")}`;
  }

  if (bucket === "bulan") {
    const [year, month] = key.split("-").map(Number);
    return new Intl.DateTimeFormat("id-ID", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(year, month - 1, 1)));
  }

  const [year, month, day] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}
