import { describe, expect, it } from "vitest";

import { resolvePeriod } from "@/lib/admin/period";
import {
  channelLabel,
  deviceLabel,
  formatCount,
  formatDelta,
  formatSessionDuration,
  parseDimensionTotals,
  parseSummary,
  parseTopPages,
  parseTrend,
  percentChange,
  previousRange,
} from "./report";

describe("parser laporan GA4", () => {
  it("parseSummary membaca metrik berurutan dan aman untuk nilai kosong", () => {
    expect(
      parseSummary({
        rows: [
          {
            metricValues: [
              { value: "120" },
              { value: "340" },
              { value: "150" },
              { value: "80.5" },
            ],
          },
        ],
      }),
    ).toEqual({
      users: 120,
      pageViews: 340,
      sessions: 150,
      avgSessionSeconds: 80.5,
    });

    expect(parseSummary({})).toEqual({
      users: 0,
      pageViews: 0,
      sessions: 0,
      avgSessionSeconds: 0,
    });
    expect(
      parseSummary({
        rows: [{ metricValues: [{ value: "x" }, { value: "-2" }] }],
      }),
    ).toEqual({
      users: 0,
      pageViews: 0,
      sessions: 0,
      avgSessionSeconds: 0,
    });
  });

  it("parseTopPages membaca path, tampilan, dan pengunjung", () => {
    expect(
      parseTopPages({
        rows: [
          {
            dimensionValues: [{ value: "/layanan" }],
            metricValues: [{ value: "40" }, { value: "25" }],
          },
        ],
      }),
    ).toEqual([{ path: "/layanan", pageViews: 40, users: 25 }]);
  });

  it("parseDimensionTotals memetakan label dan membuang nilai nol", () => {
    const response = {
      rows: [
        {
          dimensionValues: [{ value: "Organic Search" }],
          metricValues: [{ value: "30" }],
        },
        {
          dimensionValues: [{ value: "Direct" }],
          metricValues: [{ value: "0" }],
        },
        {
          dimensionValues: [{ value: "Referral" }],
          metricValues: [{ value: "5" }],
        },
      ],
    };
    expect(
      parseDimensionTotals(response, channelLabel),
    ).toEqual([
      { label: "Pencarian organik", value: 30 },
      { label: "Rujukan", value: 5 },
    ]);
  });

  it("parseTrend mengisi bucket kosong dengan 0 untuk bucket harian", () => {
    const period = resolvePeriod(
      { dari: "2026-12-01", sampai: "2026-12-03" },
      new Date("2026-12-20T03:00:00Z"),
    );
    const trend = parseTrend(
      {
        rows: [
          {
            dimensionValues: [{ value: "20261201" }],
            metricValues: [{ value: "5" }, { value: "8" }],
          },
          {
            dimensionValues: [{ value: "20261203" }],
            metricValues: [{ value: "2" }, { value: "3" }],
          },
        ],
      },
      period,
    );
    expect(trend.users).toEqual([
      { label: "1 Des", value: 5 },
      { label: "2 Des", value: 0 },
      { label: "3 Des", value: 2 },
    ]);
    expect(trend.pageViews).toEqual([
      { label: "1 Des", value: 8 },
      { label: "2 Des", value: 0 },
      { label: "3 Des", value: 3 },
    ]);
  });

  it("parseTrend memakai label bulan Indonesia untuk bucket bulanan", () => {
    const period = resolvePeriod(
      { periode: "365" },
      new Date("2026-12-20T03:00:00Z"),
    );
    const trend = parseTrend(
      {
        rows: [
          {
            dimensionValues: [{ value: "20261101" }],
            metricValues: [{ value: "10" }, { value: "20" }],
          },
          {
            dimensionValues: [{ value: "20261015" }],
            metricValues: [{ value: "4" }, { value: "6" }],
          },
        ],
      },
      period,
    );
    expect(trend.users.find((point) => point.label === "Nov 2026")?.value).toBe(10);
    expect(trend.pageViews.find((point) => point.label === "Nov 2026")?.value).toBe(20);
    expect(trend.users.find((point) => point.label === "Okt 2026")?.value).toBe(4);
  });
});

describe("helper laporan", () => {
  it("previousRange menghitung rentang sebelum periode", () => {
    expect(previousRange("2026-01-01", "2026-01-07")).toEqual({
      startKey: "2025-12-25",
      endKey: "2025-12-31",
    });
  });

  it("percentChange dan formatDelta menangani pembanding nol", () => {
    expect(percentChange(120, 100)).toBe(20);
    expect(percentChange(5, 0)).toBeNull();
    expect(formatDelta(5, 0)).toBe("Belum ada pembanding");
    expect(formatDelta(120, 100)).toBe("▲ 20% vs periode sebelumnya");
    expect(formatDelta(95, 100)).toBe("▼ 5% vs periode sebelumnya");
  });

  it("formatSessionDuration memformat detik, menit, dan jam", () => {
    expect(formatSessionDuration(0)).toBe("0 dtk");
    expect(formatSessionDuration(45)).toBe("45 dtk");
    expect(formatSessionDuration(80)).toBe("1 mnt 20 dtk");
    expect(formatSessionDuration(7500)).toBe("2 j 05 mnt");
    expect(formatSessionDuration(Number.NaN)).toBe("0 dtk");
  });

  it("formatCount memakai pemisah ribuan Indonesia", () => {
    expect(formatCount(1234)).toBe("1.234");
  });

  it("label channel dan perangkat diterjemahkan ke Bahasa Indonesia", () => {
    expect(channelLabel("Organic Search")).toBe("Pencarian organik");
    expect(channelLabel("Paid Social")).toBe("Media sosial");
    expect(channelLabel("Unassigned")).toBe("Lainnya");
    expect(channelLabel("Custom")).toBe("Custom");
    expect(deviceLabel("mobile")).toBe("Ponsel");
    expect(deviceLabel("desktop")).toBe("Komputer");
    expect(deviceLabel("tablet")).toBe("Tablet");
    expect(deviceLabel("smarttv")).toBe("smarttv");
  });
});
