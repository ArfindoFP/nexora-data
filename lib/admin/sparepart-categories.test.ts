import { describe, expect, it } from "vitest";

import {
  FALLBACK_CATEGORY_CODE,
  normalizeCategoryCode,
} from "./sparepart-categories";

describe("normalizeCategoryCode", () => {
  it("menormalkan kode kategori ke huruf kapital", () => {
    expect(normalizeCategoryCode(" lcd ")).toBe("LCD");
    expect(normalizeCategoryCode("Kam")).toBe("KAM");
  });

  it("memakai LAIN untuk kosong, null, atau kode tidak valid", () => {
    expect(normalizeCategoryCode(null)).toBe(FALLBACK_CATEGORY_CODE);
    expect(normalizeCategoryCode("  ")).toBe(FALLBACK_CATEGORY_CODE);
    expect(normalizeCategoryCode("K")).toBe(FALLBACK_CATEGORY_CODE);
    expect(normalizeCategoryCode("KAMERA1")).toBe(FALLBACK_CATEGORY_CODE);
    expect(normalizeCategoryCode("A-B")).toBe(FALLBACK_CATEGORY_CODE);
  });
});
