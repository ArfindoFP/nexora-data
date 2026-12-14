import { describe, expect, it } from "vitest";

import { marqueeCopies, marqueeDuration } from "./marquee";

describe("marqueeCopies", () => {
  it("memakai satu salinan saat lebar belum terukur atau baris kosong", () => {
    expect(marqueeCopies(1, 0)).toBe(1);
    expect(marqueeCopies(0, 1120)).toBe(1);
  });

  it("menambah salinan sampai track melebihi lebar mask", () => {
    expect(marqueeCopies(1, 1120)).toBe(4);
    expect(marqueeCopies(1, 1920)).toBe(6);
    expect(marqueeCopies(2, 1120)).toBe(2);
  });

  it("tidak menyalin lagi saat satu baris sudah lebih lebar dari mask", () => {
    expect(marqueeCopies(25, 1120)).toBe(1);
  });

  it("dibatasi 8 salinan untuk layar sangat lebar", () => {
    expect(marqueeCopies(1, 5000)).toBe(8);
  });
});

describe("marqueeDuration", () => {
  it("memberi lantai 20 detik", () => {
    expect(marqueeDuration(0)).toBe("20s");
    expect(marqueeDuration(4)).toBe("20s");
  });

  it("menambah durasi seiring jumlah kartu agar kecepatan tetap", () => {
    expect(marqueeDuration(6)).toBe("30s");
    expect(marqueeDuration(25)).toBe("125s");
  });
});
