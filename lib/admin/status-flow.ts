import type { BookingStatus, InvoiceStatus, ServiceStatus } from "./types";

/**
 * Alur status order. Hanya transisi di daftar ini yang diizinkan, sehingga
 * status tidak bisa meloncat atau dikarang. Disimpan sebagai satu sumber
 * kebenaran untuk UI, API, dan referensi migrasi SQL. Status `batal` memerlukan
 * popup pilih alasan pembatalan (hanya owner).
 */
export const ORDER_FLOW: Record<ServiceStatus, readonly ServiceStatus[]> = {
  masuk: ["diagnosa", "batal"],
  diagnosa: ["menunggu_persetujuan", "dikerjakan", "batal"],
  menunggu_persetujuan: ["dikerjakan", "batal"],
  dikerjakan: ["menunggu_sparepart", "selesai", "batal"],
  menunggu_sparepart: ["dikerjakan", "batal"],
  selesai: ["diambil"],
  diambil: [],
  batal: [],
};

/** Jalur utama untuk stepper. Cabang sparepart dan batal tidak ikut. */
export const ORDER_SEQUENCE: readonly ServiceStatus[] = [
  "masuk",
  "diagnosa",
  "menunggu_persetujuan",
  "dikerjakan",
  "selesai",
  "diambil",
];

export function nextOrderStatuses(status: ServiceStatus): ServiceStatus[] {
  return [...ORDER_FLOW[status]];
}

export function canTransitionOrder(
  from: ServiceStatus,
  to: ServiceStatus,
): boolean {
  return ORDER_FLOW[from].includes(to);
}

/** Field tambahan yang diminta popup saat pindah ke status tertentu. */
export type OrderStepField = "diagnosis" | "amount" | "estimate" | "equipment";

export type OrderStepForm = {
  fields: readonly OrderStepField[];
  requiresApproval?: boolean;
  noteRequired?: boolean;
};

/**
 * Isi popup per status tujuan, mengikuti ORDER_FLOW. Setiap langkah hanya
 * meminta data yang relevan dengan statusnya; QC dan garansi ditangani
 * terpisah di dialog. Status `batal` memerlukan popup khusus pilih alasan
 * dan catatan opsional (wajib bila alasan "Lainnya").
 */
export const ORDER_STEP_FORM: Record<ServiceStatus, OrderStepForm> = {
  masuk: { fields: [] },
  diagnosa: { fields: ["equipment"] },
  menunggu_persetujuan: { fields: ["diagnosis", "amount", "estimate"] },
  dikerjakan: { fields: [], requiresApproval: true },
  menunggu_sparepart: { fields: ["estimate"], noteRequired: true },
  selesai: { fields: [] },
  diambil: { fields: [] },
  batal: { fields: [] },
};

export type OrderStepInput = {
  diagnosis: string;
  amount: number;
  note: string;
  approval: boolean;
};

const AMOUNT_ERROR =
  "Estimasi biaya wajib diisi lebih dari 0. Isi nominal biaya lalu simpan lagi.";

/** Pesan kesalahan isian popup, atau null bila siap dikirim. */
export function orderStepError(
  target: ServiceStatus,
  input: OrderStepInput,
): string | null {
  const step = ORDER_STEP_FORM[target];
  if (step.fields.includes("diagnosis") && input.diagnosis.trim().length < 10) {
    return "Diagnosa wajib diisi minimal 10 karakter. Lengkapi diagnosa lalu simpan lagi.";
  }
  if (step.fields.includes("amount") && input.amount <= 0) {
    return AMOUNT_ERROR;
  }
  if (step.requiresApproval && !input.approval) {
    return "Centang persetujuan pelanggan dulu sebelum mengubah status.";
  }
  if (step.noteRequired && input.note.trim().length < 3) {
    return "Catatan wajib diisi minimal 3 karakter. Lengkapi catatan lalu simpan lagi.";
  }
  return null;
}

/** Validasi langkah status memakai data order yang tersimpan di database. */
export function orderStatusStepError(
  target: ServiceStatus,
  current: { diagnosis: string | null; totalAmount: number },
  input: { note?: string | null; approval?: boolean },
): string | null {
  // Nominal kosong dilaporkan lebih dulu: diagnosa tersimpan bisa pendek dan
  // pesan estimasi tetap harus muncul di server.
  if (
    ORDER_STEP_FORM[target].fields.includes("amount") &&
    current.totalAmount <= 0
  ) {
    return AMOUNT_ERROR;
  }
  return orderStepError(target, {
    diagnosis: current.diagnosis ?? "",
    amount: current.totalAmount,
    note: input.note ?? "",
    approval: input.approval ?? false,
  });
}

/** Gabungkan label persetujuan dan catatan, dipotong sesuai batas kolom note. */
export function orderStatusNote(
  note: string | null | undefined,
  approval: boolean,
): string | null {
  const parts: string[] = [];
  if (approval) parts.push("Pelanggan setuju");
  const trimmed = (note ?? "").trim();
  if (trimmed) parts.push(trimmed);
  const joined = parts.join(". ").slice(0, 500);
  return joined.length > 0 ? joined : null;
}

/** Durasi garansi opsional; kosong berarti unit diserahkan tanpa garansi. */
export function warrantyDaysError(days: string): string | null {
  const trimmed = days.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isInteger(value) && value >= 1 && value <= 3650
    ? null
    : "Durasi garansi harus berupa angka bulat 1–3650 hari. Perbaiki isian lalu simpan lagi.";
}

/** Alasan unit belum boleh berstatus diambil: invoice harus ada dan lunas. */
export function pickupInvoiceBlocker(
  status: InvoiceStatus | null | undefined,
): string | null {
  if (!status) {
    return "Invoice untuk order ini belum dibuat. Buat invoice di menu Invoice, lalu lunasi sebelum menyerahkan unit.";
  }
  if (status === "batal") {
    return "Invoice order ini sudah dibatalkan. Owner perlu menghapus invoice batal, membuat invoice baru, dan melunasinya sebelum unit diserahkan.";
  }
  if (status !== "lunas") {
    return "Invoice belum lunas. Lunasi invoice sampai status Lunas sebelum menyerahkan unit.";
  }
  return null;
}

/**
 * Alur penuh invoice termasuk transisi otomatis dari trigger pembayaran
 * (lunas kembali ke terkirim saat pembayaran dibatalkan).
 */
export const INVOICE_FLOW: Record<InvoiceStatus, readonly InvoiceStatus[]> = {
  draft: ["terkirim", "lunas", "batal"],
  terkirim: ["lunas", "batal"],
  lunas: ["terkirim"],
  batal: [],
};

/**
 * Transisi yang boleh dipilih staf lewat UI/API. `lunas` tidak ada di sini:
 * status itu hanya dihasilkan otomatis oleh sistem pembayaran.
 */
export const MANUAL_INVOICE_FLOW: Record<
  InvoiceStatus,
  readonly InvoiceStatus[]
> = {
  draft: ["terkirim", "batal"],
  terkirim: ["batal"],
  lunas: [],
  batal: [],
};

export function canTransitionInvoice(
  from: InvoiceStatus,
  to: InvoiceStatus,
): boolean {
  return INVOICE_FLOW[from].includes(to);
}

export function canManualInvoiceTransition(
  from: InvoiceStatus,
  to: InvoiceStatus,
): boolean {
  return MANUAL_INVOICE_FLOW[from].includes(to);
}

/** Field pengaturan yang hanya boleh diubah saat invoice masih draft. */
export const DRAFT_ONLY_INVOICE_FIELDS = [
  "discount_amount",
  "pph21_enabled",
  "due_at",
] as const;

/** Pesan kesalahan bila pengaturan invoice diubah setelah draft, atau null. */
export function invoiceSettingsLockedError(
  status: InvoiceStatus,
  fields: readonly string[],
): string | null {
  if (status === "draft") return null;
  const locked = DRAFT_ONLY_INVOICE_FIELDS as readonly string[];
  if (!fields.some((field) => locked.includes(field))) return null;
  return "Diskon, PPh 21, dan jatuh tempo hanya bisa diubah saat invoice masih draft. Batalkan invoice lalu buat invoice baru bila pengaturan harus diubah.";
}

/**
 * Alur booking: maju satu langkah, batal boleh dari status mana pun yang
 * belum final. Konversi ke tiket hanya untuk dikonfirmasi/dijadwalkan.
 */
export const BOOKING_FLOW: Record<BookingStatus, readonly BookingStatus[]> = {
  baru: ["dikonfirmasi", "dibatalkan"],
  dikonfirmasi: ["dijadwalkan", "dibatalkan"],
  dijadwalkan: ["dibatalkan"],
  dibatalkan: [],
};

export function canTransitionBooking(
  from: BookingStatus,
  to: BookingStatus,
): boolean {
  return BOOKING_FLOW[from].includes(to);
}

export function isBookingConvertible(status: BookingStatus): boolean {
  return status === "dikonfirmasi" || status === "dijadwalkan";
}
