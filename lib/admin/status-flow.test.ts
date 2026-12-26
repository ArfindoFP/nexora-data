import { describe, expect, it } from "vitest";
import {
  MANUAL_INVOICE_FLOW,
  ORDER_SEQUENCE,
  ORDER_STEP_FORM,
  canTransitionBooking,
  canTransitionOrder,
  invoiceSettingsLockedError,
  orderStatusNote,
  orderStatusStepError,
  orderStepError,
  pickupInvoiceBlocker,
  warrantyDaysError,
} from "./status-flow";

describe("alur status order", () => {
  it("mengizinkan transisi yang ada di alur", () => {
    expect(canTransitionOrder("masuk", "diagnosa")).toBe(true);
  });

  it("menolak transisi mundur", () => {
    expect(canTransitionOrder("selesai", "dikerjakan")).toBe(false);
  });

  it("menjaga urutan jalur utama", () => {
    expect(ORDER_SEQUENCE).toEqual([
      "masuk",
      "diagnosa",
      "menunggu_persetujuan",
      "dikerjakan",
      "selesai",
      "diambil",
    ]);
  });

  it("tidak membiarkan staf memilih lunas", () => {
    expect(MANUAL_INVOICE_FLOW.draft).not.toContain("lunas");
  });
});

describe("isian popup per alur status", () => {
  const empty = { diagnosis: "", amount: 0, note: "", approval: false };

  it("tidak mewajibkan isian saat masuk ke diagnosa", () => {
    expect(ORDER_STEP_FORM.diagnosa.fields).toEqual(["equipment"]);
    expect(orderStepError("diagnosa", empty)).toBeNull();
  });

  it("meminta diagnosa lalu biaya saat menunggu persetujuan", () => {
    expect(orderStepError("menunggu_persetujuan", empty)).toBe(
      "Diagnosa wajib diisi minimal 10 karakter. Lengkapi diagnosa lalu simpan lagi.",
    );
    expect(
      orderStepError("menunggu_persetujuan", {
        ...empty,
        diagnosis: "LCD rusak total",
      }),
    ).toBe("Estimasi biaya wajib diisi lebih dari 0. Isi nominal biaya lalu simpan lagi.");
    expect(
      orderStepError("menunggu_persetujuan", {
        ...empty,
        diagnosis: "LCD rusak total",
        amount: 250_000,
      }),
    ).toBeNull();
  });

  it("meminta persetujuan pelanggan sebelum dikerjakan", () => {
    expect(orderStepError("dikerjakan", empty)).toBe(
      "Centang persetujuan pelanggan dulu sebelum mengubah status.",
    );
    expect(orderStepError("dikerjakan", { ...empty, approval: true })).toBeNull();
  });

  it("mewajibkan catatan saat menunggu sparepart", () => {
    expect(ORDER_STEP_FORM.menunggu_sparepart.noteRequired).toBe(true);
    expect(orderStepError("menunggu_sparepart", empty)).toBe(
      "Catatan wajib diisi minimal 3 karakter. Lengkapi catatan lalu simpan lagi.",
    );
    expect(
      orderStepError("menunggu_sparepart", { ...empty, note: "tunggu LCD" }),
    ).toBeNull();
  });

  it("tidak meminta isian tambahan untuk status final", () => {
    for (const status of ["masuk", "selesai", "diambil", "batal"] as const) {
      expect(orderStepError(status, empty)).toBeNull();
    }
  });
});

describe("durasi garansi opsional", () => {
  it("mengizinkan kosong dan rentang 1–3650", () => {
    expect(warrantyDaysError("")).toBeNull();
    expect(warrantyDaysError("30")).toBeNull();
    expect(warrantyDaysError("3650")).toBeNull();
  });

  it("menolak nilai di luar rentang", () => {
    for (const value of ["0", "3651", "abc"]) {
      const message = warrantyDaysError(value);
      expect(message).toContain("1–3650 hari");
      expect(message).toContain("Perbaiki isian");
    }
  });
});

describe("penyerahan unit butuh invoice lunas", () => {
  it("membedakan invoice belum ada, batal, belum lunas, dan lunas", () => {
    expect(pickupInvoiceBlocker(null)).toBe(
      "Invoice untuk order ini belum dibuat. Buat invoice di menu Invoice, lalu lunasi sebelum menyerahkan unit.",
    );
    expect(pickupInvoiceBlocker("batal")).toBe(
      "Invoice order ini sudah dibatalkan. Owner perlu menghapus invoice batal, membuat invoice baru, dan melunasinya sebelum unit diserahkan.",
    );
    expect(pickupInvoiceBlocker("draft")).toBe(
      "Invoice belum lunas. Lunasi invoice sampai status Lunas sebelum menyerahkan unit.",
    );
    expect(pickupInvoiceBlocker("terkirim")).toBe(
      "Invoice belum lunas. Lunasi invoice sampai status Lunas sebelum menyerahkan unit.",
    );
    expect(pickupInvoiceBlocker("lunas")).toBeNull();
  });
});

describe("pengaturan invoice terkunci", () => {
  it("mengizinkan semua field saat draft", () => {
    expect(
      invoiceSettingsLockedError("draft", ["discount_amount", "due_at"]),
    ).toBeNull();
  });

  it("menolak diskon, PPh 21, dan jatuh tempo setelah draft", () => {
    for (const status of ["terkirim", "lunas", "batal"] as const) {
      expect(invoiceSettingsLockedError(status, ["discount_amount"])).not.toBeNull();
      expect(invoiceSettingsLockedError(status, ["pph21_enabled"])).not.toBeNull();
      expect(invoiceSettingsLockedError(status, ["due_at"])).not.toBeNull();
    }
  });

  it("membiarkan catatan dan status berubah setelah draft", () => {
    expect(invoiceSettingsLockedError("terkirim", ["notes"])).toBeNull();
    expect(invoiceSettingsLockedError("terkirim", ["status"])).toBeNull();
  });
});

describe("validasi langkah status di server", () => {
  it("menolak dikerjakan tanpa persetujuan pelanggan", () => {
    expect(
      orderStatusStepError(
        "dikerjakan",
        { diagnosis: "LCD rusak", totalAmount: 100_000 },
        { approval: false },
      ),
    ).toContain("persetujuan");
  });

  it("menerima dikerjakan dengan persetujuan", () => {
    expect(
      orderStatusStepError(
        "dikerjakan",
        { diagnosis: "LCD rusak", totalAmount: 100_000 },
        { approval: true },
      ),
    ).toBeNull();
  });

  it("memakai diagnosa dan nominal tersimpan untuk menunggu_persetujuan", () => {
    expect(
      orderStatusStepError(
        "menunggu_persetujuan",
        { diagnosis: "LCD pecah", totalAmount: 0 },
        {},
      ),
    ).toContain("Estimasi biaya");
    expect(
      orderStatusStepError(
        "menunggu_persetujuan",
        { diagnosis: "LCD pecah total", totalAmount: 150_000 },
        {},
      ),
    ).toBeNull();
  });

  it("mewajibkan catatan untuk menunggu_sparepart", () => {
    expect(
      orderStatusStepError(
        "menunggu_sparepart",
        { diagnosis: "LCD pecah total", totalAmount: 150_000 },
        { note: "" },
      ),
    ).toContain("Catatan wajib");
  });
});

describe("orderStatusNote", () => {
  it("menambahkan persetujuan sekali dan mengembalikan null bila kosong", () => {
    expect(orderStatusNote(null, false)).toBeNull();
    expect(orderStatusNote("  ", false)).toBeNull();
    expect(orderStatusNote(null, true)).toBe("Pelanggan setuju");
    expect(orderStatusNote("Sudah dicek", true)).toBe(
      "Pelanggan setuju. Sudah dicek",
    );
  });

  it("memotong catatan di 500 karakter", () => {
    expect(orderStatusNote("x".repeat(600), true)).toHaveLength(500);
  });
});

describe("alur status booking", () => {
  it("hanya boleh maju satu langkah", () => {
    expect(canTransitionBooking("baru", "dikonfirmasi")).toBe(true);
    expect(canTransitionBooking("baru", "dijadwalkan")).toBe(false);
  });

  it("menolak transisi mundur dan status final", () => {
    expect(canTransitionBooking("dijadwalkan", "dikonfirmasi")).toBe(false);
    expect(canTransitionBooking("dibatalkan", "baru")).toBe(false);
  });

  it("mengizinkan pembatalan sebelum status final", () => {
    expect(canTransitionBooking("baru", "dibatalkan")).toBe(true);
    expect(canTransitionBooking("dikonfirmasi", "dibatalkan")).toBe(true);
    expect(canTransitionBooking("dijadwalkan", "dibatalkan")).toBe(true);
  });
});
