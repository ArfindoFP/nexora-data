import { describe, expect, it } from "vitest";

import { paymentRowsError } from "./payment";

describe("paymentRowsError", () => {
  it("menerima total yang sama dengan sisa tagihan", () => {
    expect(paymentRowsError(150_000, [100_000, 50_000])).toBeNull();
  });

  it("menerima total di bawah sisa tagihan", () => {
    expect(paymentRowsError(150_000, [50_000])).toBeNull();
  });

  it("menolak total semua baris yang melebihi sisa", () => {
    expect(paymentRowsError(150_000, [100_000, 60_000])).toBe(
      "Total pembayaran melebihi sisa tagihan. Periksa kembali nominal yang dicatat.",
    );
  });

  it("menerima array kosong", () => {
    expect(paymentRowsError(100_000, [])).toBeNull();
  });
});
