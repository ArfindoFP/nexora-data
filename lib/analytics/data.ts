import { cacheLife } from "next/cache";

import { shiftKey, type Bucket, type Period } from "@/lib/admin/period";

import { getGa4Config } from "./env";
import { Ga4Error, runReport, type GaReportRequest } from "./ga4";
import {
  channelLabel,
  deviceLabel,
  eventLabel,
  landingPageLabel,
  parseDimensionTotals,
  parseHourTotals,
  parseSummary,
  parseTopPages,
  parseTrend,
  previousRange,
  type GaSummary,
  type LabeledTotal,
  type SeriesPoint,
  type TopPage,
} from "./report";
import { ANALYTICS_EVENTS } from "./tracking";

export type GaReportData = {
  summary: GaSummary;
  previous: GaSummary;
  trend: { users: SeriesPoint[]; pageViews: SeriesPoint[] };
  topPages: TopPage[];
  channels: LabeledTotal[];
  devices: LabeledTotal[];
  hours: SeriesPoint[];
  landingPages: LabeledTotal[];
  events: LabeledTotal[];
};

export type AnalyticsResult =
  | { data: GaReportData }
  | { error: string }
  | { unconfigured: true };

type LoaderArgs = {
  startKey: string;
  endKey: string;
  days: number;
  bucket: Bucket;
};

const SUMMARY_METRICS = [
  { name: "totalUsers" },
  { name: "screenPageViews" },
  { name: "sessions" },
  { name: "averageSessionDuration" },
];

async function fetchGaData(args: LoaderArgs): Promise<GaReportData> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });

  const config = getGa4Config();
  if (!config) {
    throw new Ga4Error("Konfigurasi Google Analytics belum lengkap.");
  }

  const currentRange = { startDate: args.startKey, endDate: args.endKey };
  const prevRange = previousRange(args.startKey, args.endKey);
  const previousDates = {
    startDate: prevRange.startKey,
    endDate: prevRange.endKey,
  };

  const trendQuery: GaReportRequest = {
    dateRanges: [currentRange],
    dimensions: [{ name: "date" }],
    metrics: [{ name: "totalUsers" }, { name: "screenPageViews" }],
    limit: args.days,
    orderBys: [{ dimension: { dimensionName: "date" } }],
  };
  const topPagesQuery: GaReportRequest = {
    dateRanges: [currentRange],
    dimensions: [{ name: "pagePath" }],
    metrics: [{ name: "screenPageViews" }, { name: "totalUsers" }],
    limit: 10,
    orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
  };
  const channelsQuery: GaReportRequest = {
    dateRanges: [currentRange],
    dimensions: [{ name: "sessionDefaultChannelGroup" }],
    metrics: [{ name: "sessions" }],
    limit: 10,
    orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
  };
  const devicesQuery: GaReportRequest = {
    dateRanges: [currentRange],
    dimensions: [{ name: "deviceCategory" }],
    metrics: [{ name: "sessions" }],
    limit: 10,
    orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
  };
  const hoursQuery: GaReportRequest = {
    dateRanges: [currentRange],
    dimensions: [{ name: "hour" }],
    metrics: [{ name: "sessions" }],
    limit: 24,
    orderBys: [{ dimension: { dimensionName: "hour" } }],
  };
  const landingPagesQuery: GaReportRequest = {
    dateRanges: [currentRange],
    dimensions: [{ name: "landingPage" }],
    metrics: [{ name: "sessions" }],
    limit: 10,
    orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
  };
  const eventsQuery: GaReportRequest = {
    dateRanges: [currentRange],
    dimensions: [{ name: "eventName" }],
    metrics: [{ name: "eventCount" }],
    dimensionFilter: {
      filter: {
        fieldName: "eventName",
        inListFilter: { values: Object.keys(ANALYTICS_EVENTS) },
      },
    },
    limit: 10,
    orderBys: [{ metric: { metricName: "eventCount" }, desc: true }],
  };

  const [
    summaryRes,
    previousRes,
    trendRes,
    topPagesRes,
    channelsRes,
    devicesRes,
    hoursRes,
    landingPagesRes,
    eventsRes,
  ] = await Promise.all([
    runReport(config, { dateRanges: [currentRange], metrics: SUMMARY_METRICS }),
    runReport(config, { dateRanges: [previousDates], metrics: SUMMARY_METRICS }),
    runReport(config, trendQuery),
    runReport(config, topPagesQuery),
    runReport(config, channelsQuery),
    runReport(config, devicesQuery),
    runReport(config, hoursQuery),
    runReport(config, landingPagesQuery),
    runReport(config, eventsQuery),
  ]);

  const start = new Date(`${args.startKey}T00:00:00+07:00`);
  const period: Period = {
    start,
    end: new Date(`${args.endKey}T23:59:59+07:00`),
    startIso: start.toISOString(),
    endIso: new Date(`${shiftKey(args.endKey, 1)}T00:00:00+07:00`).toISOString(),
    startKey: args.startKey,
    endKey: args.endKey,
    days: args.days,
    bucket: args.bucket,
    label: `${args.days} hari`,
    preset: null,
  };

  return {
    summary: parseSummary(summaryRes),
    previous: parseSummary(previousRes),
    trend: parseTrend(trendRes, period),
    topPages: parseTopPages(topPagesRes),
    channels: parseDimensionTotals(channelsRes, channelLabel),
    devices: parseDimensionTotals(devicesRes, deviceLabel),
    hours: parseHourTotals(hoursRes),
    landingPages: parseDimensionTotals(landingPagesRes, landingPageLabel),
    events: parseDimensionTotals(eventsRes, eventLabel),
  };
}

/** Muat data analitik owner dari GA4; cache 15 menit lewat `'use cache'`. */
export async function loadAnalytics(
  period: Pick<Period, "startKey" | "endKey" | "days" | "bucket">,
): Promise<AnalyticsResult> {
  if (!getGa4Config()) return { unconfigured: true };

  try {
    const data = await fetchGaData({
      startKey: period.startKey,
      endKey: period.endKey,
      days: period.days,
      bucket: period.bucket,
    });
    return { data };
  } catch (error) {
    if (error instanceof Ga4Error) return { error: error.message };
    console.error("GA4:", error);
    return { error: "Gagal memuat data Google Analytics." };
  }
}
