import { describe, expect, it } from "vitest";
import { allowedReportStatuses, callbackData, parseCallback } from "./report";

describe("allowedReportStatuses", () => {
  it("mengikuti ORDER_FLOW tanpa status terlarang bot", () => {
    expect(allowedReportStatuses("masuk")).toEqual(["diagnosa"]);
    expect(allowedReportStatuses("diagnosa")).toEqual(["dikerjakan"]);
    expect(allowedReportStatuses("dikerjakan")).toEqual(["menunggu_sparepart", "selesai"]);
    expect(allowedReportStatuses("menunggu_sparepart")).toEqual(["dikerjakan"]);
    expect(allowedReportStatuses("selesai")).toEqual([]);
  });

  it("menolak diambil, batal, menunggu_persetujuan", () => {
    const allowed = allowedReportStatuses("menunggu_persetujuan");
    expect(allowed).not.toContain("batal");
    expect(allowed).not.toContain("menunggu_persetujuan");
    expect(allowed).not.toContain("diambil");
  });
});

describe("callback data", () => {
  const uuid = "11111111-1111-1111-1111-111111111111";

  it("bolak-balik utuh untuk order", () => {
    const data = callbackData("order", uuid);
    expect(parseCallback(data)).toEqual({ kind: "order", orderId: uuid });
  });

  it("bolak-balik utuh untuk status", () => {
    const data = callbackData("status", uuid, "dikerjakan");
    expect(parseCallback(data)).toEqual({
      kind: "status",
      orderId: uuid,
      status: "dikerjakan",
    });
  });

  it("mengembalikan null untuk data tidak valid", () => {
    expect(parseCallback("x:123")).toBeNull();
    expect(parseCallback("o:not-a-uuid")).toBeNull();
    expect(parseCallback("s:11111111-1111-1111-1111-111111111111:status-tidak-ada")).toBeNull();
    expect(parseCallback("")).toBeNull();
  });
});