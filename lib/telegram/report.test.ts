import { describe, expect, it } from "vitest";
import {
  allowedReportStatuses,
  callbackData,
  parseCallback,
  parseQcText,
  parseReportAmount,
  parseReportEquipment,
  parseReportEstimate,
  reportNoteRequired,
  reportSteps,
} from "./report";

describe("allowedReportStatuses", () => {
  it("mengikuti ORDER_FLOW tanpa status terlarang bot", () => {
    expect(allowedReportStatuses("masuk")).toEqual(["diagnosa"]);
    expect(allowedReportStatuses("diagnosa")).toEqual([
      "menunggu_persetujuan",
      "dikerjakan",
    ]);
    expect(allowedReportStatuses("dikerjakan")).toEqual(["menunggu_sparepart", "selesai"]);
    expect(allowedReportStatuses("menunggu_sparepart")).toEqual(["dikerjakan"]);
    expect(allowedReportStatuses("menunggu_persetujuan")).toEqual(["dikerjakan"]);
    expect(allowedReportStatuses("selesai")).toEqual([]);
  });

  it("menolak diambil dan batal", () => {
    const allowed = allowedReportStatuses("selesai");
    expect(allowed).not.toContain("batal");
    expect(allowed).not.toContain("diambil");
  });
});

describe("reportSteps", () => {
  it("mengikuti isian popup per status", () => {
    expect(reportSteps("diagnosa")).toEqual(["equipment"]);
    expect(reportSteps("menunggu_persetujuan")).toEqual([
      "diagnosis",
      "amount",
      "estimate",
    ]);
    expect(reportSteps("dikerjakan")).toEqual(["approval"]);
    expect(reportSteps("menunggu_sparepart")).toEqual(["estimate"]);
    expect(reportSteps("selesai")).toEqual(["qc"]);
  });

  it("catatan wajib hanya saat menunggu sparepart", () => {
    expect(reportNoteRequired("menunggu_sparepart")).toBe(true);
    expect(reportNoteRequired("selesai")).toBe(false);
  });
});

describe("callback data", () => {
  const uuid = "11111111-1111-1111-1111-111111111111";

  it("bolak-balik utuh untuk order", () => {
    const data = callbackData("order", uuid);
    expect(data.length).toBeLessThanOrEqual(64);
    expect(parseCallback(data)).toEqual({ kind: "order", orderId: uuid });
  });

  it("bolak-balik utuh untuk status", () => {
    const data = callbackData("status", uuid, "selesai");
    expect(data.length).toBeLessThanOrEqual(64);
    expect(parseCallback(data)).toEqual({
      kind: "status",
      orderId: uuid,
      status: "selesai",
    });
  });

  it("bolak-balik utuh untuk QC dan lanjut QC", () => {
    expect(parseCallback(callbackData("qc", uuid, 2))).toEqual({
      kind: "qc",
      orderId: uuid,
      index: 2,
    });
    expect(parseCallback(callbackData("qc-done", uuid))).toEqual({
      kind: "qc-done",
      orderId: uuid,
    });
  });

  it("menolak data rusak", () => {
    expect(parseCallback("")).toBeNull();
    expect(parseCallback("x:abc")).toBeNull();
    expect(parseCallback(`s:${uuid}:ngawur`)).toBeNull();
  });
});

describe("parser laporan", () => {
  it("nominal ribuan", () => {
    expect(parseReportAmount("150.000")).toBe(150000);
    expect(parseReportAmount("150000")).toBe(150000);
    expect(parseReportAmount("0")).toBeNull();
    expect(parseReportAmount("")).toBeNull();
  });

  it("kelengkapan dipisah koma, unik", () => {
    expect(parseReportEquipment("Charger, Kabel USB, charger")).toEqual([
      { label: "Charger", returned: false },
      { label: "Kabel USB", returned: false },
    ]);
  });

  it("QC dari teks", () => {
    expect(parseQcText("Unit menyala, unit bersih, Unit menyala")).toEqual([
      "Unit menyala",
      "unit bersih",
    ]);
  });

  it("estimasi WIB dd-mm-yyyy hh:mm", () => {
    const now = Date.parse("2026-12-08T10:00:00+07:00");
    expect(parseReportEstimate("09-12-2026 17:00", now)).toBe(
      "2026-12-09T10:00:00.000Z",
    );
    expect(parseReportEstimate("08-12-2026 06:00", now)).toBeNull(); // sudah lewat
    expect(parseReportEstimate("31-02-2027 10:00", now)).toBeNull(); // tanggal tidak ada
    expect(parseReportEstimate("2027-02-01 10:00", now)).toBeNull(); // format salah
  });
});
