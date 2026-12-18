import { describe, expect, it } from "vitest";

import {
  buildChannelMedia,
  buildOrderCaption,
  maskPhone,
  orderPostFailure,
  photoWindow,
  type OrderPostData,
} from "./channel";

function base(overrides: Partial<OrderPostData> = {}): OrderPostData {
  return {
    ticket_number: "NXD-2612-006-ABCD",
    complaint: "Layar berkedip",
    action_plan: null,
    customer_note: null,
    pickup_scheduled_at: null,
    equipment: null,
    has_password: false,
    referral_code: null,
    customer_name: "Budi",
    customer_phone: "081234567849",
    device_type: "laptop",
    device_brand: "Asus",
    device_model: "X441",
    ...overrides,
  };
}

describe("maskPhone", () => {
  it("menyisakan 4 digit depan dan 2 digit belakang", () => {
    expect(maskPhone("081234567849")).toBe("0812******49");
  });

  it("null bila kosong", () => {
    expect(maskPhone(null)).toBeNull();
  });
});

describe("photoWindow", () => {
  it("dua riwayat: batas bawah dari riwayat lama, batas atas riwayat baru", () => {
    expect(
      photoWindow([
        { created_at: "2026-12-18T10:00:00Z" },
        { created_at: "2026-12-18T09:00:00Z" },
      ]),
    ).toEqual({
      after: "2026-12-18T09:00:00Z",
      until: "2026-12-18T10:00:00Z",
    });
  });

  it("satu riwayat: tanpa batas bawah", () => {
    expect(photoWindow([{ created_at: "2026-12-18T10:00:00Z" }])).toEqual({
      after: null,
      until: "2026-12-18T10:00:00Z",
    });
  });

  it("kosong: tidak ada rentang", () => {
    expect(photoWindow([])).toBeNull();
  });
});

describe("orderPostFailure", () => {
  it("tidak menganggap posted sebagai kegagalan", () => {
    expect(orderPostFailure("posted")).toBeNull();
  });

  it("membedakan konfigurasi, foto, database, dan Telegram", () => {
    expect(orderPostFailure("channel-config")?.status).toBe(422);
    expect(orderPostFailure("channel-config")?.message).toContain("TELEGRAM_CHANNEL_ID");

    expect(orderPostFailure("token-config")?.message).toContain("TELEGRAM_BOT_TOKEN");
    expect(orderPostFailure("no-photo")?.message).toContain("Unggah minimal 1 foto before");

    expect(orderPostFailure("claim-failed")?.message).toContain("diklaim");
    expect(orderPostFailure("signed-url-failed")?.message).toContain("service-photos");
    expect(orderPostFailure("data-read-failed")?.message).toContain("Muat ulang halaman");

    expect(orderPostFailure("telegram-failed")?.status).toBe(502);
    expect(orderPostFailure("telegram-failed")?.message).toContain("admin channel");
    expect(orderPostFailure("telegram-failed")?.message).toContain("token benar");
  });
});

describe("buildChannelMedia", () => {
  it("tanpa foto mengirim teks caption", () => {
    expect(buildChannelMedia("caption", [])).toEqual({
      kind: "text",
      text: "caption",
    });
  });

  it("satu foto dikirim sebagai foto", () => {
    expect(buildChannelMedia("caption", ["a"])).toEqual({
      kind: "photo",
      photoUrl: "a",
      caption: "caption",
    });
  });

  it("beberapa foto jadi album dengan caption hanya di item pertama", () => {
    const media = buildChannelMedia("caption", ["a", "b", "c"]);
    expect(media.kind).toBe("album");
    if (media.kind !== "album") return;
    expect(media.items).toEqual([
      { photoUrl: "a", caption: "caption" },
      { photoUrl: "b" },
      { photoUrl: "c" },
    ]);
  });

  it("memotong album di 10 foto", () => {
    const urls = Array.from({ length: 12 }, (_, index) => `f${index}`);
    const media = buildChannelMedia("caption", urls);
    expect(media.kind === "album" ? media.items.length : 0).toBe(10);
  });
});

describe("buildOrderCaption", () => {
  it("menghilangkan baris field opsional yang kosong", () => {
    const caption = buildOrderCaption(base());
    expect(caption).toContain("No. Tiket: NXD-2612-006-ABCD");
    expect(caption).toContain("Unit: Laptop · Asus X441");
    expect(caption).not.toContain("Tindakan:");
    expect(caption).not.toContain("Catatan:");
    expect(caption).not.toContain("Referral:");
    expect(caption).not.toContain("Pengambilan:");
  });

  it("menampilkan password sebagai penanda, bukan isi", () => {
    const caption = buildOrderCaption(base({ has_password: true }));
    expect(caption).toContain("Password: ada (dashboard)");
    expect(caption).not.toContain("123456");
  });

  it("menampilkan field opsional yang terisi", () => {
    const caption = buildOrderCaption(
      base({
        action_plan: "Ganti LCD",
        customer_note: "Titip sampai Sabtu",
        referral_code: "BUDI10",
        equipment: [{ label: "Charger" }, { label: "Tas" }],
      }),
    );
    expect(caption).toContain("Tindakan: Ganti LCD");
    expect(caption).toContain("Kelengkapan: Charger, Tas");
    expect(caption).toContain("Catatan: Titip sampai Sabtu");
    expect(caption).toContain("Referral: BUDI10");
  });

  it("memotong caption panjang sampai batas 1024 karakter", () => {
    const caption = buildOrderCaption(
      base({
        customer_note: "catatan ".repeat(300),
        complaint: "keluhan ".repeat(300),
      }),
    );
    expect(caption.length).toBeLessThanOrEqual(1024);
  });

  it("meng-escape karakter HTML dari input pelanggan", () => {
    const caption = buildOrderCaption(
      base({ customer_name: "Budi <script> & Co" }),
    );
    expect(caption).toContain("Budi &lt;script&gt; &amp; Co");
    expect(caption).not.toContain("<script>");
  });
});
