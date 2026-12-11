import { afterEach, describe, expect, it, vi } from "vitest";

import { apiRequest, getApiPending } from "./client-api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiRequest", () => {
  it("mengembalikan pesan saat jaringan gagal dan pending kembali nol", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );

    const result = await apiRequest("/api/admin/test");

    expect(result).toEqual({
      ok: false,
      message: "Gagal menghubungi server. Coba lagi.",
    });
    expect(getApiPending()).toBe(0);
  });
});
