import { serviceStatusLabels } from "./format";
import {
  parseListState,
  type ListFilters,
  type ListState,
} from "./list-params";
import type { ServiceStatus } from "./types";

export type OrderSortKey =
  | "ticket"
  | "customer"
  | "status"
  | "cost"
  | "created";
export type OrderSort = { key: OrderSortKey; dir: "asc" | "desc" };
export type OrderFilter = "all" | ServiceStatus | "pengajuan_batal";

const SORT_KEYS: readonly OrderSortKey[] = [
  "ticket",
  "customer",
  "status",
  "cost",
  "created",
];

const SORT_COLUMNS: Record<
  OrderSortKey,
  { column: string; referencedTable?: "customers" }
> = {
  ticket: { column: "ticket_number" },
  customer: { column: "full_name", referencedTable: "customers" },
  status: { column: "status" },
  cost: { column: "total_amount" },
  created: { column: "created_at" },
};

function rawParam(
  params: Record<string, string | string[] | undefined>,
  key: string,
): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

/** Baca state daftar + filter status + sort order dari URL. */
export function parseOrderListQuery(
  params: Record<string, string | string[] | undefined>,
): { state: ListState; status: OrderFilter; sort: OrderSort } {
  const statusRaw = rawParam(params, "status");
  const status: OrderFilter =
    statusRaw === "pengajuan_batal" ||
    (statusRaw !== undefined && statusRaw in serviceStatusLabels)
      ? (statusRaw as OrderFilter)
      : "all";

  const sortRaw = rawParam(params, "sort");
  const key = SORT_KEYS.includes(sortRaw as OrderSortKey)
    ? (sortRaw as OrderSortKey)
    : "created";
  const dir = rawParam(params, "dir") === "asc" ? "asc" : "desc";

  return { state: parseListState(params), status, sort: { key, dir } };
}

/** Filter URL order; nilai default dihilangkan agar URL bersih. */
export function orderListFilters(
  status: OrderFilter,
  sort: OrderSort,
): ListFilters {
  const isDefaultSort = sort.key === "created" && sort.dir === "desc";
  return {
    status: status === "all" ? undefined : status,
    sort: isDefaultSort ? undefined : sort.key,
    dir: isDefaultSort ? undefined : sort.dir,
  };
}

/** Kolom PostgREST untuk sortir order; `customer` lewat tabel `customers`. */
export function orderSortColumn(
  key: OrderSortKey,
): { column: string; referencedTable?: "customers" } {
  return SORT_COLUMNS[key];
}
