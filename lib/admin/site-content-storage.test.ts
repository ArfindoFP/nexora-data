import { describe, expect, it } from "vitest";

import {
  changedImageUrls,
  isImageUrlUsedByContent,
} from "@/lib/admin/site-content-storage";

describe("changedImageUrls", () => {
  it("mengembalikan URL lama yang berubah", () => {
    expect(changedImageUrls({ image_url: "lama" }, { image_url: "baru" })).toEqual([
      "lama",
    ]);
  });

  it("kosong bila sama, URL lama null, atau field tidak dikirim", () => {
    expect(changedImageUrls({ image_url: "sama" }, { image_url: "sama" })).toEqual([]);
    expect(changedImageUrls({ image_url: null }, { image_url: "baru" })).toEqual([]);
    expect(
      changedImageUrls({ image_url: "lama" }, { image_url: undefined }),
    ).toEqual([]);
  });

  it("mengembalikan kedua URL saat before/after ditukar tanpa duplikat", () => {
    expect(
      changedImageUrls(
        { before_url: "A", after_url: "B" },
        { before_url: "B", after_url: "A" },
      ),
    ).toEqual(["A", "B"]);
    expect(
      changedImageUrls(
        { before_url: "A", after_url: "A" },
        { before_url: null, after_url: null },
      ),
    ).toEqual(["A"]);
  });
});

describe("isImageUrlUsedByContent", () => {
  const empty = { gallery: [], hero: [], services: [], testimonials: [] };

  it("mendeteksi pemakaian di galeri, hero, layanan, dan avatar testimoni", () => {
    expect(
      isImageUrlUsedByContent("https://x/a", {
        ...empty,
        gallery: [{ before_url: "https://x/a", after_url: "b" }],
      }),
    ).toBe(true);
    expect(
      isImageUrlUsedByContent("https://x/a", {
        ...empty,
        hero: [{ image_url: "https://x/a" }],
      }),
    ).toBe(true);
    expect(
      isImageUrlUsedByContent("https://x/a", {
        ...empty,
        services: [{ image_url: "https://x/a" }],
      }),
    ).toBe(true);
    expect(
      isImageUrlUsedByContent("https://x/a", {
        ...empty,
        testimonials: [{ avatar_url: "https://x/a" }],
      }),
    ).toBe(true);
  });

  it("false bila tidak dirujuk baris mana pun", () => {
    expect(isImageUrlUsedByContent("https://x/a", empty)).toBe(false);
  });
});
