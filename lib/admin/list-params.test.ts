import { describe, expect, it } from "vitest";

import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZES,
  escapeLike,
  ilikeFilter,
  listHref,
  pageWindow,
  parseListState,
  rangeFor,
  rangeLabel,
} from "./list-params";

describe("parseListState", () => {
  it("memakai default untuk nilai kosong/tidak valid", () => {
    expect(parseListState({})).toEqual({ page: 1, pageSize: 25, search: "" });
    expect(parseListState({ hal: "abc", tampil: "30", cari: "  " })).toEqual({
      page: 1,
      pageSize: 25,
      search: "",
    });
    expect(parseListState({ hal: "0", tampil: "1000" }).pageSize).toBe(
      DEFAULT_PAGE_SIZE,
    );
  });

  it("menerima ukuran halaman yang diizinkan dan memotong cari", () => {
    for (const size of PAGE_SIZES) {
      expect(parseListState({ tampil: String(size) }).pageSize).toBe(size);
    }
    expect(
      parseListState({ hal: "3", tampil: "100", cari: "  budi  " }),
    ).toEqual({ page: 3, pageSize: 100, search: "budi" });
    expect(parseListState({ cari: "x".repeat(200) }).search).toHaveLength(120);
  });

  it("mengambil string pertama dari array parameter", () => {
    expect(parseListState({ hal: ["2", "9"], cari: [" ani "] })).toEqual({
      page: 2,
      pageSize: 25,
      search: "ani",
    });
  });
});

describe("pageWindow / rangeFor / rangeLabel", () => {
  it("clamp halaman dan menangani total nol", () => {
    expect(pageWindow({ page: 9, pageSize: 25, search: "" }, 60)).toEqual({
      page: 3,
      pageCount: 3,
      from: 51,
      to: 60,
    });
    expect(pageWindow({ page: 1, pageSize: 25, search: "" }, 0)).toEqual({
      page: 1,
      pageCount: 1,
      from: 0,
      to: 0,
    });
  });

  it("menghitung range nol-basis", () => {
    expect(rangeFor(1, 25)).toEqual({ from: 0, to: 24 });
    expect(rangeFor(3, 50)).toEqual({ from: 100, to: 149 });
  });

  it("memformat label rentang", () => {
    expect(rangeLabel({ from: 1, to: 25, total: 1284 })).toBe(
      "1–25 dari 1.284 data",
    );
    expect(rangeLabel({ from: 0, to: 0, total: 0 })).toBe("Belum ada data");
  });
});

describe("listHref", () => {
  const state = { page: 2, pageSize: 50 as const, search: "budi" };

  it("membawa filter dan menghilangkan default", () => {
    expect(
      listHref("/admin/order", state, { status: "baru" }, { page: 1 }),
    ).toBe("/admin/order?status=baru&tampil=50&cari=budi");
    expect(
      listHref("/admin/order", { page: 1, pageSize: 25, search: "" }, {}),
    ).toBe("/admin/order");
  });

  it("mengganti ukuran halaman dan menghapus filter bernilai kosong", () => {
    expect(
      listHref(
        "/admin/order",
        state,
        { status: "baru" },
        { pageSize: 100, page: 1, status: undefined },
      ),
    ).toBe("/admin/order?tampil=100&cari=budi");
  });

  it("meng-encode kata kunci", () => {
    expect(
      listHref("/admin/order", { page: 1, pageSize: 25, search: "a&b c" }, {}),
    ).toBe("/admin/order?cari=a%26b+c");
  });
});

describe("escapeLike / ilikeFilter", () => {
  it("meng-escape karakter khusus filter PostgREST", () => {
    expect(escapeLike('a%b_c,d(e)"f')).toBe('a\\%b\\_c\\,d\\(e\\)\\"f');
    expect(ilikeFilter("ticket_number", "NXD-1")).toBe(
      'ticket_number.ilike."%NXD-1%"',
    );
  });
});
