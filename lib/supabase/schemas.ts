import { z } from "zod";

import { MODULES } from "@/lib/admin/access";
import { normalizeEquipment } from "@/lib/admin/equipment";
import { validateImageUrl } from "@/lib/site-content";
import { isTicketNumber } from "@/lib/tickets/ticket-number";

/** Normalisasi nomor HP Indonesia menjadi digit saja (contoh: +62 815 → 0815). */
export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("62")) {
    return `0${digits.slice(2)}`;
  }
  if (digits.startsWith("8")) {
    return `0${digits}`;
  }
  return digits;
}

export const phoneSchema = z
  .string()
  .trim()
  .min(1, "Nomor HP wajib diisi")
  .transform(normalizePhone)
  .refine(
    (value) => /^[0-9]{8,15}$/.test(value),
    "Nomor HP harus 8-15 digit",
  );

export const deviceTypeSchema = z.enum(["hp", "laptop", "pc", "printer"]);

export const serviceStatusSchema = z.enum([
  "masuk",
  "diagnosa",
  "menunggu_persetujuan",
  "dikerjakan",
  "menunggu_sparepart",
  "selesai",
  "diambil",
  "batal",
]);

export const cancellationReasonSchema = z.enum([
  "customer_cancelled",
  "cost_too_high",
  "part_unavailable",
  "unrepairable",
  "unit_not_picked_up",
  "input_error",
  "other",
]);

export const invoiceStatusSchema = z.enum([
  "draft",
  "terkirim",
  "lunas",
  "batal",
]);

export const paymentMethodSchema = z.enum([
  "tunai",
  "transfer",
  "qris",
  "kartu",
  "lainnya",
]);

export const stockMovementTypeSchema = z.enum([
  "masuk",
  "keluar",
  "penyesuaian",
]);

/** `menunggu` dipakai untuk menarik ulasan yang sudah tayang. */
export const testimonialModerationSchema = z.enum([
  "menunggu",
  "disetujui",
  "ditolak",
]);

const uuidSchema = z.uuid("ID tidak valid");
export const uuidParamSchema = uuidSchema;
const optionalTimestamp = z.iso.datetime({ offset: true }).nullish();

const paginationFields = {
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
};

export const paginationQuerySchema = z.strictObject({ ...paginationFields });

// ---------------------------------------------------------------------------
// Auth admin
// ---------------------------------------------------------------------------
export const loginSchema = z.strictObject({
  email: z.email("Email tidak valid").max(160),
  password: z.string().min(8, "Password minimal 8 karakter").max(200),
});

// ---------------------------------------------------------------------------
// Pelanggan & perangkat
// ---------------------------------------------------------------------------
export const customerCreateSchema = z.strictObject({
  full_name: z.string().trim().min(2).max(120),
  phone: phoneSchema,
  email: z.email("Email tidak valid").max(160).nullish(),
  address: z.string().trim().max(500).nullish(),
  notes: z.string().trim().max(1000).nullish(),
});

export const customerUpdateSchema = customerCreateSchema.partial();

export const customersQuerySchema = z.strictObject({
  search: z.string().trim().max(120).optional(),
  ...paginationFields,
});

export const deviceCreateSchema = z.strictObject({
  customer_id: uuidSchema,
  device_type: deviceTypeSchema,
  brand: z.string().trim().min(1).max(80),
  model: z.string().trim().max(120).optional(),
  serial_number: z.string().trim().max(120).nullish(),
  notes: z.string().trim().max(1000).nullish(),
});

export const deviceUpdateSchema = deviceCreateSchema.partial();

export const devicesQuerySchema = z.strictObject({
  customer_id: uuidSchema.optional(),
  ...paginationFields,
});

// ---------------------------------------------------------------------------
// Order servis
// ---------------------------------------------------------------------------
const equipmentItemSchema = z.strictObject({
  label: z.string().trim().min(1).max(40),
  returned: z.boolean().default(false),
});

/** Daftar bawaan pelanggan; normalisasi yang sama dipakai UI. */
export const equipmentSchema = z
  .array(equipmentItemSchema)
  .max(10)
  .transform(normalizeEquipment);

export const orderCreateSchema = z.strictObject({
  customer_id: uuidSchema,
  device_id: uuidSchema,
  complaint: z.string().trim().min(3).max(2000),
  diagnosis: z.string().trim().max(2000).nullish(),
  estimated_finish_at: optionalTimestamp,
  total_amount: z.number().int().min(0).max(1_000_000_000_000).optional(),
  equipment: equipmentSchema.optional(),
  action_plan: z.string().trim().max(2000).nullish(),
  device_password: z.string().trim().max(200).nullish(),
  customer_note: z.string().trim().max(2000).nullish(),
  pickup_scheduled_at: optionalTimestamp,
  referral_code_id: uuidSchema.nullish(),
});

export const orderUpdateSchema = z.strictObject({
  complaint: z.string().trim().min(3).max(2000).optional(),
  diagnosis: z.string().trim().max(2000).nullish(),
  estimated_finish_at: optionalTimestamp,
  total_amount: z.number().int().min(0).max(1_000_000_000_000).optional(),
  assigned_technician_id: z.string().uuid().nullable().optional(),
  equipment: equipmentSchema.optional(),
  action_plan: z.string().trim().max(2000).nullish(),
  device_password: z.string().trim().max(200).nullish(),
  customer_note: z.string().trim().max(2000).nullish(),
  pickup_scheduled_at: optionalTimestamp,
  referral_code_id: uuidSchema.nullish(),
});

export const orderStatusSchema = z
  .strictObject({
    status: serviceStatusSchema,
    note: z.string().trim().max(500).nullish(),
    approval: z.boolean().optional(),
    public_note: z.string().trim().max(500).nullish(),
    warranty_days: z.number().int().min(1).max(3650).optional(),
    warranty_terms: z.string().trim().max(1000).nullish(),
    equipment_snapshot: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    returned_equipment: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    cancellation_reason: cancellationReasonSchema.optional(),
    cancellation_note: z.string().trim().max(500).nullish(),
  })
  .refine(
    ({ status, returned_equipment, equipment_snapshot }) =>
      (returned_equipment === undefined && equipment_snapshot === undefined) ||
      (status === "diambil" &&
        returned_equipment !== undefined &&
        equipment_snapshot !== undefined &&
        returned_equipment.every((label) => equipment_snapshot.includes(label))),
    { path: ["returned_equipment"], message: "Checklist harus sesuai snapshot perlengkapan Diambil" },
  )
  .refine(
    ({ status, cancellation_reason }) =>
      status !== "batal" || cancellation_reason !== undefined,
    { path: ["cancellation_reason"], message: "Alasan pembatalan wajib diisi" },
  )
  .refine(
    ({ cancellation_reason, cancellation_note }) =>
      cancellation_reason !== "other" ||
      (cancellation_note !== null &&
        cancellation_note !== undefined &&
        cancellation_note.trim().length >= 10),
    {
      path: ["cancellation_note"],
      message: 'Catatan wajib diisi minimal 10 karakter untuk alasan "Lainnya"',
    },
  );

export const orderCancelRequestSchema = z.strictObject({
  reason: z.string().trim().min(3).max(500),
});

export const ordersQuerySchema = z.strictObject({
  status: serviceStatusSchema.optional(),
  customer_id: uuidSchema.optional(),
  ...paginationFields,
});

// ---------------------------------------------------------------------------
// Invoice, item, pembayaran
// ---------------------------------------------------------------------------
export const invoiceCreateSchema = z.strictObject({
  order_id: uuidSchema,
  discount_amount: z.number().int().min(0).max(1_000_000_000_000).optional(),
  pph21_enabled: z.boolean().optional(),
  due_at: optionalTimestamp,
  notes: z.string().trim().max(1000).nullish(),
});

export const invoiceUpdateSchema = z.strictObject({
  status: invoiceStatusSchema.optional(),
  discount_amount: z.number().int().min(0).max(1_000_000_000_000).optional(),
  pph21_enabled: z.boolean().optional(),
  due_at: optionalTimestamp,
  notes: z.string().trim().max(1000).nullish(),
});

export const invoicesQuerySchema = z.strictObject({
  status: invoiceStatusSchema.optional(),
  ...paginationFields,
});

export const listCandidatesQuerySchema = z.strictObject({
  search: z.string().trim().max(120).optional(),
  ...paginationFields,
});

export const invoiceItemCreateSchema = z.strictObject({
  sparepart_id: uuidSchema.nullish(),
  description: z.string().trim().min(1).max(300),
  quantity: z.number().int().min(1).max(100_000),
  unit_price: z.number().int().min(0).max(1_000_000_000_000),
});

export const invoiceItemUpdateSchema = invoiceItemCreateSchema.partial();

export const paymentCreateSchema = z.strictObject({
  amount: z.number().int().min(1).max(1_000_000_000_000),
  method: paymentMethodSchema.default("tunai"),
  reference: z.string().trim().max(120).nullish(),
  paid_at: optionalTimestamp,
});

export const paymentUpdateSchema = z.strictObject({
  amount: z.number().int().min(1).max(1_000_000_000_000).optional(),
  method: paymentMethodSchema.optional(),
  reference: z.string().trim().max(120).nullish(),
  paid_at: optionalTimestamp,
});

// ---------------------------------------------------------------------------
// Kode referral
// ---------------------------------------------------------------------------
const referralCodeValue = z
  .string()
  .trim()
  .min(2, "Kode minimal 2 karakter")
  .max(40)
  .regex(/^[A-Za-z0-9_-]+$/, "Kode hanya huruf, angka, _ dan -")
  .transform((value) => value.toUpperCase());

const referralFields = {
  code: referralCodeValue,
  owner_name: z.string().trim().max(120).nullish(),
  description: z.string().trim().max(500).nullish(),
  discount_type: z.enum(["percent", "amount"]),
  discount_value: z.number().int().min(1).max(1_000_000_000_000),
  starts_at: optionalTimestamp,
  ends_at: optionalTimestamp,
  is_active: z.boolean(),
};

export const referralCreateSchema = z
  .strictObject(referralFields)
  .refine(
    (value) =>
      value.discount_type !== "percent" || value.discount_value <= 100,
    { path: ["discount_value"], message: "Diskon persen maksimal 100." },
  )
  .refine(
    (value) => !value.starts_at || !value.ends_at || value.ends_at > value.starts_at,
    { path: ["ends_at"], message: "Waktu selesai harus setelah waktu mulai." },
  );

export const referralUpdateSchema = z
  .strictObject(referralFields)
  .partial()
  .refine(
    (value) =>
      value.discount_type !== "percent" ||
      value.discount_value === undefined ||
      value.discount_value <= 100,
    { path: ["discount_value"], message: "Diskon persen maksimal 100." },
  )
  .refine(
    (value) => !value.starts_at || !value.ends_at || value.ends_at > value.starts_at,
    { path: ["ends_at"], message: "Waktu selesai harus setelah waktu mulai." },
  );

export const invoiceReferralSchema = z.strictObject({ code: referralCodeValue });

// ---------------------------------------------------------------------------
// Staf
// ---------------------------------------------------------------------------
export const permissionEntrySchema = z.strictObject({
  module: z.enum(MODULES),
  can_view: z.boolean(),
  can_manage: z.boolean(),
  can_delete: z.boolean(),
  can_view_cost: z.boolean().optional(),
});

const presetSchema = z.enum(["teknisi", "kasir", "operasional"]);

export const staffCreateSchema = z
  .strictObject({
    email: z.email("Email tidak valid").max(160),
    full_name: z.string().trim().min(2).max(120),
    mode: z.enum(["password", "invite"]).default("password"),
    password: z.string().min(8, "Password minimal 8 karakter").max(72).optional(),
    role: z.enum(["owner", "admin", "teknisi"]).default("admin"),
    preset: presetSchema.optional(),
    permissions: z.array(permissionEntrySchema).max(MODULES.length).optional(),
  })
  .refine((value) => value.mode !== "password" || Boolean(value.password), {
    message: "Password wajib diisi untuk mode password.",
    path: ["password"],
  });

export const staffUpdateSchema = z.strictObject({
  role: z.enum(["owner", "admin", "teknisi"]).optional(),
  is_active: z.boolean().optional(),
  preset: presetSchema.optional(),
  permissions: z.array(permissionEntrySchema).max(MODULES.length).optional(),
});

export const staffPasswordResetSchema = z
  .strictObject({
    mode: z.enum(["password", "email"]).default("password"),
    password: z.string().min(8, "Password minimal 8 karakter").max(72).optional(),
  })
  .refine((value) => value.mode !== "password" || Boolean(value.password), {
    message: "Password baru wajib diisi.",
    path: ["password"],
  });

// ---------------------------------------------------------------------------
// Sparepart & stok
// ---------------------------------------------------------------------------
export const sparepartCreateSchema = z.strictObject({
  sku: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(1, "Kategori wajib dipilih.").max(80),
  unit: z.string().trim().max(20).optional(),
  cost_price: z.number().int().min(0).max(1_000_000_000_000).optional(),
  sell_price: z.number().int().min(0).max(1_000_000_000_000).optional(),
  min_stock: z.number().int().min(0).max(1_000_000).optional(),
  is_active: z.boolean().optional(),
});

// stock_quantity sengaja tidak ada: stok hanya lewat stock_movements.
export const sparepartUpdateSchema = sparepartCreateSchema.partial();

export const sparepartCategoryCreateSchema = z.strictObject({
  name: z.string().trim().min(1, "Nama kategori wajib diisi.").max(80),
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2,6}$/, "Kode kategori harus 2–6 huruf kapital.")
    .transform((value) => value.toUpperCase()),
});

export const sparepartCategoryUpdateSchema = sparepartCategoryCreateSchema.partial();

export const deleteSparepartCategoryQuerySchema = z.strictObject({
  move_to: uuidSchema.optional(),
});

export const sparepartsQuerySchema = z.strictObject({
  search: z.string().trim().max(120).optional(),
  is_active: z.enum(["true", "false"]).optional(),
  ...paginationFields,
});

export const nextSparepartSkuQuerySchema = z.strictObject({
  code: z.string().trim().max(20).optional(),
});

export const stockMovementCreateSchema = z
  .strictObject({
    movement_type: stockMovementTypeSchema,
    quantity: z.number().int().min(-1_000_000).max(1_000_000),
    order_id: uuidSchema.nullish(),
    note: z.string().trim().max(500).nullish(),
  })
  .refine(
    (value) =>
      value.movement_type === "penyesuaian"
        ? value.quantity !== 0
        : value.quantity > 0,
    "Jumlah masuk/keluar harus > 0; penyesuaian tidak boleh 0",
  );

export const stockMovementsQuerySchema = z.strictObject({
  ...paginationFields,
});

// ---------------------------------------------------------------------------
// Garansi
// ---------------------------------------------------------------------------
export const warrantyCreateSchema = z.strictObject({
  order_id: uuidSchema,
  duration_days: z.number().int().min(1).max(3650),
  starts_at: optionalTimestamp,
  terms: z.string().trim().max(1000).nullish(),
});

export const warrantyUpdateSchema = z.strictObject({
  duration_days: z.number().int().min(1).max(3650).optional(),
  starts_at: optionalTimestamp,
  terms: z.string().trim().max(1000).nullish(),
});

export const warrantiesQuerySchema = z.strictObject({
  order_id: uuidSchema.optional(),
  ...paginationFields,
});

// ---------------------------------------------------------------------------
// Testimoni
// ---------------------------------------------------------------------------
export const testimonialsQuerySchema = z.strictObject({
  status: z.enum(["menunggu", "disetujui", "ditolak"]).optional(),
  ...paginationFields,
});

// ---------------------------------------------------------------------------
// Konten situs publik (hero, layanan, galeri)
// ---------------------------------------------------------------------------
// Gambar hanya boleh path lokal atau URL publik bucket galeri milik env.
const imageUrlSchema = (message = "URL gambar tidak diizinkan") =>
  z.string().trim().max(400).refine(validateImageUrl, message);

const serviceKindSchema = z.enum(["tambahan", "detail"]);

// Path lokal atau https; "//host" ditolak karena bukan tautan internal.
const serviceHrefSchema = z
  .string()
  .trim()
  .max(200)
  .regex(/^(?!\/\/)(\/|https:\/\/)/, "Tautan harus path lokal atau https://");

export const heroUpdateSchema = z.strictObject({
  eyebrow: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(90),
  subtitle: z.string().trim().min(1).max(300),
  badge_1: z.string().trim().min(1).max(60).nullish(),
  badge_2: z.string().trim().min(1).max(60).nullish(),
  badge_3: z.string().trim().min(1).max(60).nullish(),
  image_url: imageUrlSchema(),
  image_alt: z.string().trim().min(1).max(160),
});

/** Rollback unggahan konten yang gagal disimpan ke database. */
export const uploadedImageCleanupSchema = z.strictObject({
  url: imageUrlSchema("URL gambar tidak diizinkan"),
});

const serviceOfferingFields = {
  kind: serviceKindSchema,
  slug: z
    .string()
    .trim()
    .regex(
      /^[a-z0-9-]{1,40}$/,
      "Slug hanya huruf kecil, angka, dan tanda hubung",
    ),
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).nullish(),
  href: serviceHrefSchema.nullish(),
  image_url: imageUrlSchema().nullish(),
  image_alt: z.string().trim().min(1).max(160).nullish(),
  sort_order: z.number().int().min(0).max(9999),
  is_active: z.boolean(),
};

export const serviceOfferingCreateSchema = z
  .strictObject({
    ...serviceOfferingFields,
    sort_order: serviceOfferingFields.sort_order.default(0),
    is_active: serviceOfferingFields.is_active.default(true),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "detail") {
      if (!value.image_url) {
        ctx.addIssue({
          code: "custom",
          path: ["image_url"],
          message: "Blok detail wajib punya foto",
        });
      }
      if (!value.image_alt) {
        ctx.addIssue({
          code: "custom",
          path: ["image_alt"],
          message: "Blok detail wajib punya teks alt foto",
        });
      }
    } else if (!value.href) {
      // Layanan tambahan dirender sebagai <Link>, href kosong = tautan mati.
      ctx.addIssue({
        code: "custom",
        path: ["href"],
        message: "Kartu layanan wajib punya tautan",
      });
    }

    if (
      value.kind !== "tambahan" &&
      !deviceTypeSchema.safeParse(value.slug).success
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["slug"],
        message: "Slug harus hp, laptop, pc, atau printer",
      });
    }
  });

// PATCH parsial sengaja tanpa aturan lintas-field maupun default: konsistensi
// akhir (foto & tautan wajib) dijaga check constraint DB, yang dipetakan ke 422.
// Default sort_order/is_active hanya di create — kalau ikut di sini, PATCH satu
// judul akan diam-diam mengurutkan ulang dan mengaktifkan kembali baris.
export const serviceOfferingUpdateSchema = z
  .strictObject(serviceOfferingFields)
  .partial();

const galleryItemFields = {
  device: deviceTypeSchema,
  device_model: z.string().trim().min(1).max(60),
  title: z.string().trim().min(1).max(90),
  complaint: z.string().trim().min(1).max(300),
  solution: z.string().trim().min(1).max(300),
  duration: z.string().trim().min(1).max(30),
  before_url: imageUrlSchema("URL foto sebelum tidak diizinkan"),
  before_alt: z.string().trim().min(1).max(160),
  after_url: imageUrlSchema("URL foto sesudah tidak diizinkan"),
  after_alt: z.string().trim().min(1).max(160),
  sort_order: z.number().int().min(0).max(9999),
  is_active: z.boolean(),
};

export const galleryItemCreateSchema = z.strictObject({
  ...galleryItemFields,
  sort_order: galleryItemFields.sort_order.default(0),
  is_active: galleryItemFields.is_active.default(true),
});

// Sama seperti layanan: PATCH tidak boleh membawa default sort_order/is_active.
export const galleryItemUpdateSchema = z
  .strictObject(galleryItemFields)
  .partial();

// ---------------------------------------------------------------------------
// Endpoint publik
// ---------------------------------------------------------------------------
const ticketNumberSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .refine(isTicketNumber, "Format nomor tiket tidak valid");

export const publicServiceStatusSchema = z.strictObject({
  ticket_number: ticketNumberSchema,
  phone: phoneSchema,
});

export const publicWarrantySchema = z.strictObject({
  ticket_number: ticketNumberSchema,
  phone: phoneSchema,
});

// Booking publik sebelum unit diterima.
export const bookingMethodSchema = z.enum(["datang", "panggil", "jemput"]);

export const bookingStatusSchema = z.enum([
  "baru",
  "dikonfirmasi",
  "dijadwalkan",
  "dibatalkan",
]);

export const publicBookingSchema = z
  .strictObject({
    full_name: z.string().trim().min(2).max(80),
    phone: phoneSchema,
    device_type: deviceTypeSchema,
    brand: z.string().trim().max(80).optional(),
    model: z.string().trim().max(120).optional(),
    complaint: z.string().trim().min(10).max(2000),
    method: bookingMethodSchema,
    // Usulan jadwal dari form publik, masih dikonfirmasi admin.
    scheduled_at: optionalTimestamp,
    // Form publik boleh mengirim string kosong saat "datang ke toko".
    address: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? undefined : value,
      z
        .string()
        .trim()
        .min(10, "Alamat minimal 10 karakter")
        .max(300, "Alamat maksimal 300 karakter")
        .optional(),
    ),
  })
  .refine((value) => value.method === "datang" || Boolean(value.address), {
    path: ["address"],
    message: "Alamat wajib diisi untuk panggil teknisi atau kurir jemput-antar",
  });

export const bookingUpdateSchema = z.strictObject({
  status: bookingStatusSchema.optional(),
  note: z.string().trim().max(500).nullish(),
  scheduled_at: optionalTimestamp,
});

export const rateKindSchema = z.enum(["keluhan", "tabel"]);

export const rateChangeSchema = z.strictObject({
  rate_id: uuidSchema.nullish(),
  kind: rateKindSchema,
  device_type: deviceTypeSchema,
  label: z.string().trim().min(1, "Label wajib diisi").max(120),
  price_label: z
    .string()
    .trim()
    .min(1, "Harga wajib diisi")
    .max(60, "Harga maksimal 60 karakter"),
  detail: z.string().trim().max(400).nullish(),
  sort_order: z.number().int().min(0).max(9999).default(0),
  is_active: z.boolean().default(true),
});

export const rateDecisionSchema = z.strictObject({
  action: z.enum(["setujui", "tolak"]),
  note: z.string().trim().max(300).nullish(),
});

export const publicTestimonialSchema = z.strictObject({
  customer_name: z.string().trim().min(2).max(80),
  phone: phoneSchema.optional(),
  rating: z.number().int().min(1).max(5),
  message: z.string().trim().min(10).max(2000),
  ticket_number: ticketNumberSchema.nullish(),
});

export const testimonialSourceSchema = z.enum(["situs", "google_maps"]);

const GOOGLE_REVIEW_HOSTS = ["www.google.com", "maps.google.com", "maps.app.goo.gl", "g.co"];

function isGoogleReviewUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    if (!GOOGLE_REVIEW_HOSTS.includes(url.hostname)) return false;
    // google.com juga dipakai layanan lain; tautan ulasan selalu di /maps.
    return url.hostname !== "www.google.com" || url.pathname.startsWith("/maps");
  } catch {
    return false;
  }
}

const AVATAR_GOOGLE_HOST = "googleusercontent.com";

/**
 * Foto pelanggan hanya boleh dari unggahan bucket galeri Supabase atau foto
 * profil Google; host lain akan ditolak next/image saat render.
 */
export function isAllowedAvatarUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    if (
      url.hostname === AVATAR_GOOGLE_HOST ||
      url.hostname.endsWith(`.${AVATAR_GOOGLE_HOST}`)
    ) {
      return true;
    }

    const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!baseUrl) return false;
    return (
      url.hostname === new URL(baseUrl).hostname &&
      url.pathname.startsWith("/storage/v1/object/public/gallery/")
    );
  } catch {
    return false;
  }
}

/** Input admin untuk ulasan yang disalin dari Google Maps. */
export const adminTestimonialCreateSchema = z.strictObject({
  customer_name: z.string().trim().min(2, "Nama minimal 2 karakter").max(80),
  rating: z.number().int().min(1).max(5),
  message: z.string().trim().min(10, "Ulasan minimal 10 karakter").max(2000),
  source_url: z
    .string()
    .trim()
    .max(400)
    .refine(isGoogleReviewUrl, "Tautan harus dari Google Maps (https)")
    .optional(),
  avatar_url: z
    .url()
    .max(500)
    .refine(
      isAllowedAvatarUrl,
      "Foto harus dari unggahan atau foto profil Google (lh3.googleusercontent.com)",
    )
    .optional(),
  created_at: z.iso.date().optional(),
});

/** PATCH moderasi: ubah status, tanda sorotan, dan/atau foto. Minimal satu field. */
export const testimonialPatchSchema = z
  .strictObject({
    status: testimonialModerationSchema.optional(),
    featured: z.boolean().optional(),
    avatar_url: z
      .url()
      .max(500)
      .refine(
        isAllowedAvatarUrl,
        "Foto harus dari unggahan atau foto profil Google (lh3.googleusercontent.com)",
      )
      .nullable()
      .optional(),
  })
  .refine(
    (value) =>
      value.status !== undefined ||
      value.featured !== undefined ||
      value.avatar_url !== undefined,
    {
      message: "Tidak ada perubahan",
    },
  );
