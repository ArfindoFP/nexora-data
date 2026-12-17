import { describe, expect, it } from "vitest";

import {
  orderListFilters,
  orderSortColumn,
  parseOrderListQuery,
} from "./order-list";

describe("parseOrderListQuery", () => {
  it("memakai default tanpa parameter", () => {
    expect(parseOrderListQuery({})).toEqual({
      state: { page: 1, pageSize: 25, search: "" },
      status: "all",
      sort: { key: "created", dir: "desc" },
    });
  });

  it("menerima status valid termasuk pengajuan_batal", () => {
    expect(parseOrderListQuery({ status: "pengajuan_batal" }).status).toBe(
      "pengajuan_batal",
    );
    expect(parseOrderListQuery({ status: "dikerjakan" }).status).toBe(
      "dikerjakan",
    );
  });

  it("kembali ke default untuk status atau sort tidak valid", () => {
    expect(parseOrderListQuery({ status: "ngawur" }).status).toBe("all");
    expect(
      parseOrderListQuery({ sort: "x", dir: "naik" }).sort,
    ).toEqual({ key: "created", dir: "desc" });
  });

  it("menerima sort dan arah valid", () => {
    expect(
      parseOrderListQuery({ sort: "customer", dir: "asc" }).sort,
    ).toEqual({ key: "customer", dir: "asc" });
  });

  it("meneruskan hal, tampil, dan cari lewat parseListState", () => {
    expect(
      parseOrderListQuery({ hal: "2", tampil: "100", cari: " budi " }),
    ).toEqual({
      state: { page: 2, pageSize: 100, search: "budi" },
      status: "all",
      sort: { key: "created", dir: "desc" },
    });
  });
});

describe("orderListFilters", () => {
  it("menghilangkan nilai default dari query", () => {
    expect(orderListFilters("all", { key: "created", dir: "desc" })).toEqual({
      status: undefined,
      sort: undefined,
      dir: undefined,
    });
    expect(
      orderListFilters("pengajuan_batal", { key: "cost", dir: "asc" }),
    ).toEqual({ status: "pengajuan_batal", sort: "cost", dir: "asc" });
  });
});

describe("orderSortColumn", () => {
  it("memetakan kolom sort dan referensi pelanggan", () => {
    expect(orderSortColumn("customer")).toEqual({
      column: "full_name",
      referencedTable: "customers",
    });
    expect(orderSortColumn("ticket")).toEqual({ column: "ticket_number" });
    expect(orderSortColumn("cost")).toEqual({ column: "total_amount" });
    expect(orderSortColumn("created")).toEqual({ column: "created_at" });
  });
});
