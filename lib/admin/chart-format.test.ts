import { describe, expect, it } from "vitest";

import {
  formatChartAxis,
  formatChartValue,
  type ChartFormat,
} from "./chart-format";
import { formatRupiah } from "./format";

describe("formatChartValue", () => {
  it("memformat angka, persen, hari, dan order", () => {
    expect(formatChartValue(12, "number")).toBe("12");
    expect(formatChartValue(12.5, "percent")).toBe("12,5%");
    expect(formatChartValue(3, "days")).toBe("3 hari");
    expect(formatChartValue(4, "orders")).toBe("4 order");
  });

  it("memakai format rupiah untuk uang", () => {
    expect(formatChartValue(1_500_000, "currency")).toBe(formatRupiah(1_500_000));
  });
});

describe("formatChartAxis", () => {
  it("meringkas angka besar", () => {
    expect(formatChartAxis(1_500_000, "currency")).toContain("Rp");
    expect(formatChartAxis(1_500_000, "currency")).toMatch(/1,5\s?jt/);
    expect(formatChartAxis(50, "percent")).toBe("50%");
    expect(formatChartAxis(1_500, "number")).toMatch(/1,5\s?rb/);
  });

  it("semua kode format menghasilkan teks", () => {
    const formats: ChartFormat[] = [
      "number",
      "currency",
      "percent",
      "days",
      "orders",
    ];
    for (const format of formats) {
      expect(formatChartValue(1, format).length).toBeGreaterThan(0);
      expect(formatChartAxis(1, format).length).toBeGreaterThan(0);
    }
  });
});
