import { describe, expect, it } from "vitest";

import { canFinishHold, HOLD_DURATION_MS } from "./hold-progress";

describe("canFinishHold", () => {
  it("menolak tahan yang kurang dari tiga detik", () => {
    expect(canFinishHold(2999, HOLD_DURATION_MS, true)).toBe(false);
  });

  it("menerima tahan yang mencapai tiga detik", () => {
    expect(canFinishHold(HOLD_DURATION_MS, HOLD_DURATION_MS, true)).toBe(true);
  });

  it("menolak tahan yang sudah dibatalkan", () => {
    expect(canFinishHold(HOLD_DURATION_MS, HOLD_DURATION_MS, false)).toBe(false);
  });

  it("menolak callback ulang setelah fase tahan berakhir", () => {
    expect(canFinishHold(HOLD_DURATION_MS, HOLD_DURATION_MS, false)).toBe(false);
  });
});
