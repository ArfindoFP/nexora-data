import { formatRupiah } from "./format";

export type ChartFormat =
  | "number"
  | "currency"
  | "percent"
  | "days"
  | "orders";

const numberFormat = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 1,
});

const compactFormat = new Intl.NumberFormat("id-ID", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function formatChartValue(value: number, format: ChartFormat): string {
  switch (format) {
    case "currency":
      return formatRupiah(value);
    case "percent":
      return `${numberFormat.format(value)}%`;
    case "days":
      return `${numberFormat.format(value)} hari`;
    case "orders":
      return `${numberFormat.format(value)} order`;
    default:
      return numberFormat.format(value);
  }
}

/** Format ringkas untuk tick sumbu, supaya label tidak memenuhi grafik. */
export function formatChartAxis(value: number, format: ChartFormat): string {
  if (format === "currency") {
    return `Rp ${compactFormat.format(value)}`;
  }
  if (format === "percent") {
    return `${compactFormat.format(value)}%`;
  }
  return compactFormat.format(value);
}
