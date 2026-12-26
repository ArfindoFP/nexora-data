import { describe, expect, it } from "vitest";

import {
  deviceUpdateSchema,
  invoiceReferralSchema,
  referralCreateSchema,
  referralUpdateSchema,
  galleryItemCreateSchema,
  galleryItemUpdateSchema,
  heroUpdateSchema,
  publicBookingSchema,
  serviceOfferingCreateSchema,
  serviceOfferingUpdateSchema,
  orderStatusSchema,
  adminTestimonialCreateSchema,
  nextSparepartSkuQuerySchema,
  deleteSparepartCategoryQuerySchema,
  sparepartCategoryCreateSchema,
  sparepartCategoryUpdateSchema,
  sparepartCreateSchema,
  sparepartUpdateSchema,
  testimonialPatchSchema,
} from "./schemas";

describe("sparepartCreateSchema", () => {
  it("menerima sparepart tanpa sku agar server mengisi otomatis", () => {
    expect(
      sparepartCreateSchema.safeParse({
        name: "LCD iPhone 11",
        category: "LCD / Layar",
      }).success,
    ).toBe(true);
  });

  it("menolak sku kosong yang dikirim eksplisit", () => {
    expect(
      sparepartCreateSchema.safeParse({
        sku: "   ",
        name: "LCD iPhone 11",
        category: "LCD / Layar",
      }).success,
    ).toBe(false);
  });

  it("mewajibkan kategori diisi", () => {
    for (const category of [undefined, "", "   ", null]) {
      expect(
        sparepartCreateSchema.safeParse({
          name: "LCD iPhone 11",
          ...(category === undefined ? {} : { category }),
        }).success,
      ).toBe(false);
    }
  });

  it("mengizinkan kategori tidak dikirim saat update, tapi menolak kosong/null", () => {
    expect(
      sparepartUpdateSchema.safeParse({ name: "LCD iPhone 11" }).success,
    ).toBe(true);
    expect(
      sparepartUpdateSchema.safeParse({ category: "LCD / Layar" }).success,
    ).toBe(true);
    expect(sparepartUpdateSchema.safeParse({ category: "" }).success).toBe(false);
    expect(sparepartUpdateSchema.safeParse({ category: null }).success).toBe(false);
  });
});

describe("sparepartCategoryCreateSchema", () => {
  it("menerima nama dan kode 2-6 huruf lalu menormalkan kode ke kapital", () => {
    const result = sparepartCategoryCreateSchema.safeParse({
      name: "  Kamera ",
      code: " kam ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({ name: "Kamera", code: "KAM" });
    }
  });

  it("menolak nama kosong, kode terlalu pendek/panjang, atau kode non-huruf", () => {
    for (const payload of [
      { name: "", code: "KAM" },
      { name: "Kamera", code: "K" },
      { name: "Kamera", code: "KAMERA1" },
      { name: "Kamera", code: "KA1" },
      { name: "Kamera", code: "KAMERAA" },
    ]) {
      expect(sparepartCategoryCreateSchema.safeParse(payload).success).toBe(false);
    }
  });

  it("update kategori menerima sebagian isian", () => {
    expect(sparepartCategoryUpdateSchema.safeParse({ name: "Kamera" }).success).toBe(true);
    const code = sparepartCategoryUpdateSchema.safeParse({ code: "camera" });
    expect(code.success).toBe(true);
    if (code.success) expect(code.data).toEqual({ code: "CAMERA" });
    expect(sparepartCategoryUpdateSchema.safeParse({ code: "ca1" }).success).toBe(false);
    expect(sparepartCategoryUpdateSchema.safeParse({}).success).toBe(true);
  });
});

describe("deleteSparepartCategoryQuerySchema", () => {
  it("menerima move_to uuid opsional dan menolak nilai bukan uuid", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(deleteSparepartCategoryQuerySchema.safeParse({}).success).toBe(true);
    expect(
      deleteSparepartCategoryQuerySchema.safeParse({ move_to: id }).success,
    ).toBe(true);
    expect(
      deleteSparepartCategoryQuerySchema.safeParse({ move_to: "bukan-uuid" }).success,
    ).toBe(false);
  });
});

describe("nextSparepartSkuQuerySchema", () => {
  it("menerima kode opsional", () => {
    expect(nextSparepartSkuQuerySchema.safeParse({ code: "LCD" }).success).toBe(true);
    expect(nextSparepartSkuQuerySchema.safeParse({}).success).toBe(true);
    expect(nextSparepartSkuQuerySchema.safeParse({ category: "LCD" }).success).toBe(false);
  });
});

const base = {
  full_name: "Budi Santoso",
  phone: "0812-3456-7890",
  device_type: "laptop",
  complaint: "Layar blank setelah kena air",
  method: "jemput",
  address: "Jl. Pulo Gebang No. 10, Jakarta Timur",
};

describe("deviceUpdateSchema", () => {
  // Form edit perangkat selalu mengirim customer_id; skema update wajib menerimanya.
  it("menerima customer_id beserta field lain", () => {
    const result = deviceUpdateSchema.safeParse({
      customer_id: "11111111-1111-4111-8111-111111111111",
      brand: "Asus",
    });
    expect(result.success).toBe(true);
  });
});

describe("orderStatusSchema", () => {
  it("menerima label yang dicentang dan daftar kosong saat Diambil", () => {
    const selected = orderStatusSchema.safeParse({
      status: "diambil",
      equipment_snapshot: ["Charger", "Tas/case"],
      returned_equipment: ["  Charger  "],
    });
    expect(selected.success).toBe(true);
    if (selected.success) expect(selected.data.returned_equipment).toEqual(["Charger"]);

    expect(
      orderStatusSchema.safeParse({
        status: "diambil",
        equipment_snapshot: ["Charger", "Tas/case"],
        returned_equipment: [],
      }).success,
    ).toBe(true);
  });

  it("mempertahankan payload lama tanpa checklist", () => {
    expect(orderStatusSchema.safeParse({ status: "diambil" }).success).toBe(true);
  });

  it("mengharuskan snapshot lengkap untuk checklist baru dan membatasi pilihan ke snapshot", () => {
    expect(
      orderStatusSchema.safeParse({
        status: "diambil",
        returned_equipment: ["Charger"],
      }).success,
    ).toBe(false);
    expect(
      orderStatusSchema.safeParse({
        status: "diambil",
        equipment_snapshot: ["Charger", "Tas/case"],
        returned_equipment: ["Adaptor"],
      }).success,
    ).toBe(false);
    expect(
      orderStatusSchema.safeParse({
        status: "diambil",
        equipment_snapshot: ["Charger", "Tas/case"],
        returned_equipment: ["Charger"],
      }).success,
    ).toBe(true);
  });

  it("mewajibkan snapshot jika checklist pengembalian dikirim", () => {
    expect(
      orderStatusSchema.safeParse({
        status: "diambil",
        returned_equipment: ["Charger"],
      }).success,
    ).toBe(false);
  });

  it("menolak label kosong, terlalu panjang, lebih dari sepuluh label, atau status selain Diambil", () => {
    expect(
      orderStatusSchema.safeParse({
        status: "diambil",
        returned_equipment: ["  "],
      }).success,
    ).toBe(false);
    expect(
      orderStatusSchema.safeParse({
        status: "diambil",
        returned_equipment: ["x".repeat(41)],
      }).success,
    ).toBe(false);
    expect(
      orderStatusSchema.safeParse({
        status: "diambil",
        returned_equipment: Array.from({ length: 11 }, (_, index) => `Item ${index}`),
      }).success,
    ).toBe(false);
    expect(
      orderStatusSchema.safeParse({
        status: "selesai",
        returned_equipment: ["Charger"],
      }).success,
    ).toBe(false);
  });

  it("menerima public_note opsional dan menolak yang lebih dari 500 karakter", () => {
    const trimmed = orderStatusSchema.safeParse({
      status: "selesai",
      public_note: "  Ganti LCD  ",
    });
    expect(trimmed.success).toBe(true);
    if (trimmed.success) expect(trimmed.data.public_note).toBe("Ganti LCD");
    expect(orderStatusSchema.safeParse({ status: "selesai", public_note: null }).success).toBe(true);
    expect(orderStatusSchema.safeParse({ status: "selesai" }).success).toBe(true);
    expect(
      orderStatusSchema.safeParse({ status: "selesai", public_note: "x".repeat(501) }).success,
    ).toBe(false);
  });

  it("menerima approval boolean dan menolak tipe lain", () => {
    expect(
      orderStatusSchema.safeParse({ status: "dikerjakan", approval: true }).success,
    ).toBe(true);
    expect(
      orderStatusSchema.safeParse({ status: "dikerjakan", approval: "ya" }).success,
    ).toBe(false);
  });
});

describe("referral schemas", () => {
  const validReferral = {
    code: "  budi-10 ",
    owner_name: "Budi",
    description: null,
    discount_type: "percent",
    discount_value: 10,
    starts_at: "2026-12-01T00:00:00Z",
    ends_at: "2026-12-31T23:00:00Z",
    is_active: true,
  };

  it("menormalkan kode dan menerima masa aktif berjam", () => {
    const result = referralCreateSchema.safeParse(validReferral);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.code).toBe("BUDI-10");
  });

  it("menolak diskon persen di atas 100 dan masa terbalik", () => {
    expect(
      referralCreateSchema.safeParse({ ...validReferral, discount_value: 101 })
        .success,
    ).toBe(false);
    expect(
      referralCreateSchema.safeParse({
        ...validReferral,
        ends_at: "2026-11-30T23:00:00Z",
      }).success,
    ).toBe(false);
  });

  it("menolak PATCH yang mengubah diskon menjadi lebih dari 100%", () => {
    expect(
      referralUpdateSchema.safeParse({
        discount_type: "percent",
        discount_value: 101,
      }).success,
    ).toBe(false);
  });

  it("kode untuk invoice dinormalkan ke huruf besar", () => {
    const result = invoiceReferralSchema.safeParse({ code: " budi-10 " });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.code).toBe("BUDI-10");
  });
});

describe("publicBookingSchema", () => {
  it("menormalkan nomor HP ke format lokal", () => {
    const result = publicBookingSchema.safeParse(base);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.phone).toBe("081234567890");

    const international = publicBookingSchema.safeParse({
      ...base,
      phone: "+62 812-3456-7890",
    });
    expect(international.success).toBe(true);
    if (international.success) {
      expect(international.data.phone).toBe("081234567890");
    }
  });

  it("menolak keluhan yang terlalu pendek", () => {
    expect(
      publicBookingSchema.safeParse({ ...base, complaint: "rusak" }).success,
    ).toBe(false);
  });

  it("menolak metode dan perangkat di luar daftar", () => {
    expect(
      publicBookingSchema.safeParse({ ...base, method: "kurir" }).success,
    ).toBe(false);
    expect(
      publicBookingSchema.safeParse({ ...base, device_type: "tv" }).success,
    ).toBe(false);
  });

  it("menolak field tambahan dari klien", () => {
    expect(
      publicBookingSchema.safeParse({ ...base, status: "dikonfirmasi" })
        .success,
    ).toBe(false);
  });

  it("mewajibkan alamat untuk panggil dan jemput", () => {
    expect(
      publicBookingSchema.safeParse({ ...base, address: undefined }).success,
    ).toBe(false);
    expect(
      publicBookingSchema.safeParse({ ...base, method: "panggil" }).success,
    ).toBe(true);
  });

  it("mengizinkan datang tanpa alamat", () => {
    expect(
      publicBookingSchema.safeParse({ ...base, method: "datang", address: undefined })
        .success,
    ).toBe(true);
  });

  it("menerima alamat kosong dari form untuk datang ke toko", () => {
    expect(
      publicBookingSchema.safeParse({ ...base, method: "datang", address: "" })
        .success,
    ).toBe(true);
    expect(
      publicBookingSchema.safeParse({ ...base, method: "jemput", address: "  " })
        .success,
    ).toBe(false);
  });
});

type ParseResult = {
  success: boolean;
  error?: { issues: { path: PropertyKey[] }[] };
};

function errorPaths(result: ParseResult): string[] {
  if (result.success) return [];
  return (result.error?.issues ?? []).map((issue) => issue.path.map(String).join("."));
}

const heroPayload = {
  eyebrow: "Servis perangkat · Pulo Gebang",
  title: "Servis HP, Laptop, PC & Printer",
  subtitle: "Perangkat diperiksa dulu, biaya disepakati, baru dikerjakan.",
  badge_1: "Diagnosa gratis",
  badge_2: null,
  badge_3: null,
  image_url: "/images/hero-devices.jpg",
  image_alt: "Laptop, handphone, PC, dan printer yang kami servis",
};

describe("heroUpdateSchema", () => {
  it("menerima hero lengkap dari form", () => {
    expect(heroUpdateSchema.safeParse(heroPayload).success).toBe(true);
  });

  it("menolak teks kosong atau terlalu panjang beserta path-nya", () => {
    const result = heroUpdateSchema.safeParse({
      ...heroPayload,
      title: "x".repeat(91),
      badge_1: "   ",
    });

    expect(errorPaths(result)).toEqual(
      expect.arrayContaining(["title", "badge_1"]),
    );
  });

  it("menolak gambar dari domain asing", () => {
    expect(
      heroUpdateSchema.safeParse({
        ...heroPayload,
        image_url: "https://evil.com/hero.webp",
      }).success,
    ).toBe(false);
  });

  it("menolak field tambahan dari klien", () => {
    expect(
      heroUpdateSchema.safeParse({ ...heroPayload, id: true }).success,
    ).toBe(false);
  });
});

const offeringPayload = {
  kind: "detail",
  slug: "hp",
  title: "Servis HP",
  description: "Layar, baterai, konektor, sampai perbaikan board.",
  image_url: "/images/repair-lab.webp",
  image_alt: "Foto servis HP",
};

describe("serviceOfferingCreateSchema", () => {
  it("menerima layanan utama dengan slug perangkat", () => {
    expect(serviceOfferingCreateSchema.safeParse(offeringPayload).success).toBe(
      true,
    );
  });

  it("memberi default sort_order 0 dan is_active true", () => {
    const result = serviceOfferingCreateSchema.safeParse(offeringPayload);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.sort_order).toBe(0);
      expect(result.data.is_active).toBe(true);
    }
  });

  it("menolak slug bebas untuk layanan utama", () => {
    const result = serviceOfferingCreateSchema.safeParse({
      ...offeringPayload,
      slug: "sabun",
    });

    expect(errorPaths(result)).toContain("slug");
  });

  it("menerima slug bebas untuk layanan tambahan", () => {
    expect(
      serviceOfferingCreateSchema.safeParse({
        kind: "tambahan",
        slug: "sabun",
        title: "Cuci perangkat",
        href: "/kontak",
      }).success,
    ).toBe(true);
  });

  it("menolak layanan tambahan tanpa href", () => {
    const result = serviceOfferingCreateSchema.safeParse({
      kind: "tambahan",
      slug: "sabun",
      title: "Cuci perangkat",
    });

    expect(errorPaths(result)).toContain("href");
  });

  it("menolak blok detail tanpa foto dan alt", () => {
    const result = serviceOfferingCreateSchema.safeParse({
      kind: "detail",
      slug: "hp",
      title: "Servis HP",
    });

    expect(errorPaths(result)).toEqual(
      expect.arrayContaining(["image_url", "image_alt"]),
    );
  });

  it("menerima blok detail yang lengkap", () => {
    expect(
      serviceOfferingCreateSchema.safeParse({
        kind: "detail",
        slug: "laptop",
        title: "Servis Laptop",
        image_url: "/images/laptop-repair-tall.webp",
        image_alt: "Bagian dalam laptop terbuka",
      }).success,
    ).toBe(true);
  });

  it("menolak image_url dari domain asing", () => {
    expect(
      serviceOfferingCreateSchema.safeParse({
        ...offeringPayload,
        image_url: "https://evil.com/a.webp",
      }).success,
    ).toBe(false);
  });
});

describe("serviceOfferingUpdateSchema", () => {
  it("menerima PATCH parsial tanpa field gambar dan href", () => {
    expect(
      serviceOfferingUpdateSchema.safeParse({ title: "Servis HP Baru" }).success,
    ).toBe(true);
    expect(
      serviceOfferingUpdateSchema.safeParse({ is_active: false }).success,
    ).toBe(true);
    expect(
      serviceOfferingUpdateSchema.safeParse({ kind: "detail" }).success,
    ).toBe(true);
  });

  it("tidak menyuntikkan default sort_order/is_active ke PATCH", () => {
    const result = serviceOfferingUpdateSchema.safeParse({
      title: "Servis HP Baru",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({ title: "Servis HP Baru" });
    }
  });
});

const galleryPayload = {
  device: "laptop",
  device_model: "Asus ROG Strix G15",
  title: "Pembersihan Thermal Paste & Fan Macet",
  complaint: "Laptop mati mendadak saat rendering video.",
  solution: "Pembersihan kerak debu dan penggantian pasta thermal.",
  duration: "2 jam",
  before_url: "/images/laptop-repair-tall.webp",
  before_alt: "Pendingin laptop kotor tertutup debu",
  after_url: "/images/laptop-repair-wide.webp",
  after_alt: "Pendingin laptop bersih setelah dibersihkan",
};

describe("galleryItemCreateSchema", () => {
  it("menerima kasus galeri lengkap", () => {
    expect(galleryItemCreateSchema.safeParse(galleryPayload).success).toBe(true);
  });

  it("menolak perangkat di luar daftar dan judul terlalu panjang", () => {
    const result = galleryItemCreateSchema.safeParse({
      ...galleryPayload,
      device: "tv",
      title: "x".repeat(91),
    });

    expect(errorPaths(result)).toEqual(
      expect.arrayContaining(["device", "title"]),
    );
  });

  it("menolak foto sebelum dari domain asing", () => {
    expect(
      galleryItemCreateSchema.safeParse({
        ...galleryPayload,
        before_url: "https://evil.com/a.webp",
      }).success,
    ).toBe(false);
  });
});

describe("galleryItemUpdateSchema", () => {
  it("menerima PATCH parsial tanpa field gambar", () => {
    expect(
      galleryItemUpdateSchema.safeParse({ title: "Judul baru" }).success,
    ).toBe(true);
    expect(
      galleryItemUpdateSchema.safeParse({ is_active: false }).success,
    ).toBe(true);
  });

  it("tidak menyuntikkan default sort_order/is_active ke PATCH", () => {
    const result = galleryItemUpdateSchema.safeParse({ title: "Judul baru" });

    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toEqual({ title: "Judul baru" });
  });
});

describe("adminTestimonialCreateSchema", () => {
  const valid = {
    customer_name: "Budi Santoso",
    rating: 5,
    message: "Servis cepat, unit bersih, harga sesuai.",
    source_url: "https://www.google.com/maps/place/nexora-data/reviews",
    created_at: "2026-10-01",
  };

  it("menerima ulasan Google lengkap", () => {
    expect(adminTestimonialCreateSchema.safeParse(valid).success).toBe(true);
  });

  it("menerima ulasan tanpa tautan dan tanpa tanggal", () => {
    expect(
      adminTestimonialCreateSchema.safeParse({
        customer_name: valid.customer_name,
        rating: 4,
        message: valid.message,
      }).success,
    ).toBe(true);
  });

  it("menolak tautan non-Google, non-https, dan google.com di luar /maps", () => {
    for (const source_url of [
      "https://evil.com/ulasan",
      "http://maps.google.com/x",
      "https://www.google.com/search?q=nexora",
    ]) {
      expect(adminTestimonialCreateSchema.safeParse({ ...valid, source_url }).success).toBe(false);
    }
  });

  it("menolak field tak dikenal seperti status", () => {
    expect(adminTestimonialCreateSchema.safeParse({ ...valid, status: "disetujui" }).success).toBe(
      false,
    );
  });

  it("menolak rating di luar 1-5 dan isi terlalu pendek", () => {
    expect(adminTestimonialCreateSchema.safeParse({ ...valid, rating: 6 }).success).toBe(false);
    expect(adminTestimonialCreateSchema.safeParse({ ...valid, message: "ok" }).success).toBe(false);
  });

  it("menerima foto profil Google", () => {
    expect(
      adminTestimonialCreateSchema.safeParse({
        ...valid,
        avatar_url: "https://lh3.googleusercontent.com/a/ACg8ocJ=s120-c-rp-mo-br100",
      }).success,
    ).toBe(true);
  });

  it("menerima foto dari bucket galeri Supabase saja", () => {
    const previous = process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
    try {
      expect(
        adminTestimonialCreateSchema.safeParse({
          ...valid,
          avatar_url:
            "https://project.supabase.co/storage/v1/object/public/gallery/testimonials/a.webp",
        }).success,
      ).toBe(true);
      expect(
        adminTestimonialCreateSchema.safeParse({
          ...valid,
          avatar_url:
            "https://project.supabase.co/storage/v1/object/public/other/a.webp",
        }).success,
      ).toBe(false);
    } finally {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = previous;
    }
  });

  it("menolak host lain dan non-https", () => {
    for (const avatar_url of [
      "https://example.com/avatar.webp",
      "http://lh3.googleusercontent.com/a/abc",
    ]) {
      expect(adminTestimonialCreateSchema.safeParse({ ...valid, avatar_url }).success).toBe(false);
    }
  });
});

describe("testimonialPatchSchema", () => {
  it("menerima status saja, featured saja, dan avatar_url saja", () => {
    expect(testimonialPatchSchema.safeParse({ status: "disetujui" }).success).toBe(true);
    expect(testimonialPatchSchema.safeParse({ featured: true }).success).toBe(true);
    expect(
      testimonialPatchSchema.safeParse({
        avatar_url: "https://lh3.googleusercontent.com/a/ACg8ocJ=s120",
      }).success,
    ).toBe(true);
  });

  it("menerima avatar_url null untuk hapus foto", () => {
    expect(
      testimonialPatchSchema.safeParse({ avatar_url: null }).success,
    ).toBe(true);
  });

  it("menolak body kosong, field tak dikenal, dan foto dari host lain", () => {
    expect(testimonialPatchSchema.safeParse({}).success).toBe(false);
    expect(testimonialPatchSchema.safeParse({ moderated_by: null }).success).toBe(false);
    for (const avatar_url of [
      "http://lh3.googleusercontent.com/a/abc",
      "https://bad.com/x",
    ]) {
      expect(testimonialPatchSchema.safeParse({ avatar_url }).success).toBe(false);
    }
  });
});
