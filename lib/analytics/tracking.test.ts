import { describe, expect, it } from "vitest";

import { isTrackedPath } from "./tracking";

describe("isTrackedPath", () => {
  it("melacak halaman publik", () => {
    expect(isTrackedPath("/")).toBe(true);
    expect(isTrackedPath("/layanan")).toBe(true);
    expect(isTrackedPath("/administrator")).toBe(true);
  });

  it("tidak melacak area admin dan gerbang sambutan", () => {
    expect(isTrackedPath("/admin")).toBe(false);
    expect(isTrackedPath("/admin/analitik")).toBe(false);
    expect(isTrackedPath("/selamat-datang")).toBe(false);
  });
});
