import { describe, expect, it } from "vitest";
import { safeEqual } from "./secret";

describe("safeEqual", () => {
  it("true untuk string identik", () => {
    expect(safeEqual("rahasia-panjang", "rahasia-panjang")).toBe(true);
  });

  it("false untuk string berbeda", () => {
    expect(safeEqual("rahasia-a", "rahasia-b")).toBe(false);
  });

  it("false untuk panjang berbeda tanpa melempar error", () => {
    expect(safeEqual("pendek", "jauh-lebih-panjang")).toBe(false);
  });

  it("false bila salah satu kosong", () => {
    expect(safeEqual("", "rahasia")).toBe(false);
  });
});
