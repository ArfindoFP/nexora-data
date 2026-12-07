import { describe, expect, it, vi } from "vitest";

import { dbErrorResponse } from "./http";

async function read(response: Response) {
  return (await response.json()) as { error: { message: string } };
}

describe("dbErrorResponse", () => {
  it("memetakan kode dikenal ke pesan Indonesia", async () => {
    const response = dbErrorResponse({ code: "23505", message: "duplicate" });
    expect(response?.status).toBe(409);
    expect((await read(response!)).error.message).toBe("Data sudah ada (duplikat).");
  });

  it("kode tak dikenal: log detail, klien hanya pesan umum", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = dbErrorResponse({
      code: "XX000",
      message: 'relation "customers" does not exist',
    });

    expect(response?.status).toBe(400);
    const body = JSON.stringify(await read(response!));
    expect(body).not.toContain("customers");
    expect(spy).toHaveBeenCalled();

    spy.mockRestore();
  });

  it("tanpa error mengembalikan null", () => {
    expect(dbErrorResponse(null)).toBeNull();
  });
});
