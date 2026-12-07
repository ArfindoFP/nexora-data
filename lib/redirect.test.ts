import { describe, expect, it } from "vitest";

import { safeNextPath } from "./redirect";

describe("safeNextPath", () => {
  const fallback = "/admin/set-password";

  it("meneruskan path internal", () => {
    expect(safeNextPath("/admin/order", fallback)).toBe("/admin/order");
    expect(safeNextPath("/", fallback)).toBe("/");
  });

  it("menolak URL absolut dan protocol-relative", () => {
    expect(safeNextPath("https://evil.com", fallback)).toBe(fallback);
    expect(safeNextPath("//evil.com", fallback)).toBe(fallback);
    expect(safeNextPath("/\\evil.com", fallback)).toBe(fallback);
    expect(safeNextPath("javascript:alert(1)", fallback)).toBe(fallback);
  });

  it("memakai fallback saat kosong", () => {
    expect(safeNextPath(null, fallback)).toBe(fallback);
    expect(safeNextPath("", fallback)).toBe(fallback);
  });
});
