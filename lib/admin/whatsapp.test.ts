import { describe, expect, it } from "vitest";

import { site } from "@/lib/site";

import type { Order } from "./types";
import { orderStatusMessage, waCustomerLink, waNumber } from "./whatsapp";

describe("waNumber", () => {
  it("menerima format lokal, internasional, dan tanpa nol", () => {
    expect(waNumber("0815-1616-343")).toBe("628151616343");
    expect(waNumber("+62 815 1616 343")).toBe("628151616343");
    expect(waNumber("8151616343")).toBe("628151616343");
  });

  it("menolak nomor yang terlalu pendek atau kosong", () => {
    expect(waNumber("")).toBeNull();
    expect(waNumber(null)).toBeNull();
    expect(waNumber("12345")).toBeNull();
  });
});

const order: Order = {
  id: "e2b1f4c8-1111-4a1a-8f00-000000000001",
  ticket_number: "NXD-2611-001-K9M4",
  customer_id: "e2b1f4c8-1111-4a1a-8f00-000000000002",
  device_id: "e2b1f4c8-1111-4a1a-8f00-000000000003",
  complaint: "Layar berkedip",
  diagnosis: null,
  action_plan: null,
  device_password: null,
  customer_note: null,
  pickup_scheduled_at: null,
  referral_code_id: null,
  status: "selesai",
  estimated_finish_at: null,
  total_amount: 0,
  assigned_technician_id: null,
  equipment: [],
  cancel_requested_at: null,
  cancel_requested_by: null,
  cancel_request_reason: null,
  cancellation_reason: null,
  cancellation_note: null,
  created_at: "2026-11-13T02:00:00.000Z",
  customer: { full_name: "Budi", phone: "08151616343" },
  device: {
    device_type: "laptop",
    brand: "Asus",
    model: "A416",
    serial_number: null,
  },
};

describe("orderStatusMessage", () => {
  it("memuat nama, kode servis, status, dan tautan tracking", () => {
    const message = orderStatusMessage(order);

    expect(message).toContain("Halo Budi");
    expect(message).toContain("Asus A416");
    expect(message).toContain("NXD-2611-001-K9M4");
    expect(message).toContain("Status: Selesai");
    expect(message).toContain(`${site.url}/cek-status`);
    expect(message).toContain("kode=NXD-2611-001-K9M4");
  });

  it("memakai status pengganti setelah perubahan status", () => {
    const message = orderStatusMessage(order, "batal");

    expect(message).toContain("Status: Batal");
    expect(message).toContain("Mohon maaf atas ketidaknyamanannya");
    expect(message).toContain("Servis unit Anda sudah kami batalkan");
  });

  it("mengajak ulasan hanya setelah unit diambil", () => {
    const diambil = orderStatusMessage(order, "diambil");
    expect(diambil).toContain("30 detik");
    expect(diambil).toContain("#testimoni");

    expect(orderStatusMessage(order, "selesai")).not.toContain("30 detik");
  });
});

const warranty = {
  duration_days: 30,
  starts_at: "2026-11-29T03:00:00.000Z",
  expires_at: "2026-12-29T03:00:00.000Z",
  terms: "Tidak berlaku untuk kerusakan akibat cairan.",
};

describe("warrantyCard in orderStatusMessage", () => {
  it("menulis kartu garansi hanya saat diambil dan data ada", () => {
    const message = orderStatusMessage(order, "diambil", warranty);

    expect(message).toContain("Garansi: 30 hari");
    expect(message).toContain("Mulai: 29 Nov 2026");
    expect(message).toContain("Berlaku sampai: 29 Des 2026");
    expect(message).toContain("Syarat: Tidak berlaku untuk kerusakan akibat cairan.");
    expect(message).toContain("#garansi");
    expect(message).not.toContain("Garansi mengikuti kesepakatan");
  });

  it("tidak menulis kartu garansi pada status lain", () => {
    expect(orderStatusMessage(order, "selesai", warranty)).not.toContain("Garansi: 30 hari");
    expect(orderStatusMessage(order, "diambil")).toContain("Garansi mengikuti kesepakatan");
  });

  it("memotong syarat panjang dan mengabaikan syarat kosong", () => {
    const longTerms = "a".repeat(301);
    const message = orderStatusMessage(order, "diambil", { ...warranty, terms: longTerms });
    expect(message).toContain(`Syarat: ${"a".repeat(300)}…`);
    expect(message).not.toContain("a".repeat(301));

    const blank = orderStatusMessage(order, "diambil", { ...warranty, terms: "   " });
    expect(blank).not.toContain("Syarat:");
  });
});

describe("waCustomerLink", () => {
  it("membangun tautan wa.me ke nomor pelanggan", () => {
    const link = waCustomerLink(order);

    expect(link?.startsWith("https://wa.me/628151616343?text=")).toBe(true);
  });

  it("null bila nomor pelanggan tidak ada", () => {
    expect(waCustomerLink({ ...order, customer: null })).toBeNull();
  });
});
