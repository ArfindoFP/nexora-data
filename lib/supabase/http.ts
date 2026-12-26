import { NextResponse } from "next/server";
import type { ZodError, ZodType } from "zod";

export type ApiErrorBody = {
  error: {
    message: string;
    details?: unknown;
  };
};

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status });
}

export function jsonError(message: string, status = 400, details?: unknown) {
  const body: ApiErrorBody = {
    error: details === undefined ? { message } : { message, details },
  };
  return NextResponse.json(body, { status });
}

function validationDetails(error: {
  issues: { path: PropertyKey[]; message: string }[];
}) {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join("."),
    message: issue.message,
  }));
}

const STATUS_LABELS: Record<string, string> = {
  masuk: "Masuk",
  diagnosa: "Diagnosa",
  menunggu_persetujuan: "Menunggu persetujuan",
  dikerjakan: "Dikerjakan",
  menunggu_sparepart: "Menunggu sparepart",
  selesai: "Selesai",
  diambil: "Diambil",
  batal: "Batal",
  draft: "Draft",
  terkirim: "Terkirim",
  lunas: "Lunas",
  baru: "Baru",
  dikonfirmasi: "Dikonfirmasi",
  dijadwalkan: "Dijadwalkan",
  dibatalkan: "Dibatalkan",
};

const DEFAULT_ZOD = /^(Too small|Too big|Invalid|Unrecognized|Expected|Required)/i;

function issueText(issue: {
  code?: string;
  origin?: string;
  format?: string;
  minimum?: number | bigint;
  maximum?: number | bigint;
  message: string;
}): string {
  if (!DEFAULT_ZOD.test(issue.message)) return issue.message;

  if (issue.code === "too_small") {
    const min = String(issue.minimum ?? 0);
    if (issue.origin === "string") return `minimal ${min} karakter`;
    if (issue.origin === "array") return `minimal ${min} item`;
    return `nilai minimal ${min}`;
  }
  if (issue.code === "too_big") {
    const max = String(issue.maximum ?? 0);
    if (issue.origin === "string") return `maksimal ${max} karakter`;
    if (issue.origin === "array") return `maksimal ${max} item`;
    return `nilai maksimal ${max}`;
  }
  if (issue.code === "invalid_format") {
    if (issue.format === "email") return "email tidak valid";
    if (issue.format === "uuid") return "ID tidak valid";
    if (issue.format === "url") return "URL tidak valid";
    return "format tidak valid";
  }
  if (issue.code === "invalid_type") return "wajib diisi atau tipe datanya salah";
  if (issue.code === "unrecognized_keys") return "ada kolom tidak dikenal";
  return issue.message;
}

function validationMessage(
  error: ZodError,
  mode: "body" | "query",
): string {
  const first = error.issues[0];
  if (!first) {
    return mode === "body"
      ? "Validasi gagal. Perbaiki isian lalu simpan lagi."
      : "Query tidak valid. Perbaiki parameter URL lalu muat ulang.";
  }
  const field = first.path.map(String).join(".") || "permintaan";
  const instruction =
    mode === "body"
      ? "Perbaiki isian lalu simpan lagi."
      : "Perbaiki parameter URL lalu muat ulang.";
  return `Validasi gagal pada ${field}: ${issueText(first)}. ${instruction}`;
}

export async function parseBody<T>(
  request: Request,
  schema: ZodType<T>,
): Promise<{ data: T } | { error: NextResponse }> {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return {
      error: jsonError(
        "Body harus JSON yang valid. Muat ulang halaman lalu coba simpan lagi.",
        400,
      ),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      error: jsonError(
        validationMessage(parsed.error, "body"),
        422,
        validationDetails(parsed.error),
      ),
    };
  }

  return { data: parsed.data };
}

export function parseQuery<T>(
  request: Request,
  schema: ZodType<T>,
): { data: T } | { error: NextResponse } {
  const url = new URL(request.url);
  const raw = Object.fromEntries(url.searchParams.entries());
  const parsed = schema.safeParse(raw);

  if (!parsed.success) {
    return {
      error: jsonError(
        validationMessage(parsed.error, "query"),
        422,
        validationDetails(parsed.error),
      ),
    };
  }

  return { data: parsed.data };
}

const TOKEN_RULES: Array<[string, number, string]> = [
  ["INVOICE_DRAFT_TIDAK_BOLEH_PUNYA_PEMBAYARAN", 422, "Invoice draft belum boleh punya pembayaran. Kirim invoice dulu sebelum mencatat pembayaran."],
  ["INVOICE_TERKIRIM_SUDAH_LUNAS", 422, "Invoice terkirim sudah terbayar penuh. Jangan tambah pembayaran; batalkan pembayaran yang salah lewat menu pembayaran."],
  ["INVOICE_LUNAS_BELUM_DIBAYAR_PENUH", 422, "Invoice berstatus lunas tapi belum dibayar penuh. Catat pembayaran kekurangannya dulu."],
  ["INVOICE_BELUM_TERKIRIM", 422, "Pembayaran hanya bisa dicatat untuk invoice berstatus terkirim. Kirim invoice dulu."],
  ["PEMBAYARAN_MELEBIHI_SISA", 422, "Total pembayaran melebihi sisa tagihan invoice. Periksa kembali nominal yang dicatat."],
  ["INVOICE_BATAL_TIDAK_BOLEH_DIUBAH", 422, "Item invoice batal tidak bisa diubah; cara melanjutkan adalah membuat invoice baru untuk order ini."],
  ["INVOICE_LUNAS_TIDAK_BOLEH_DIUBAH", 422, "Item invoice sudah lunas sehingga tidak bisa diubah atau dihapus. Minta owner menghapus pembayaran bila item perlu dikoreksi."],
  ["BATAL_ORDER_KHUSUS_OWNER", 403, "Hanya owner yang boleh membatalkan order. Minta owner membatalkan order ini."],
  ["BATAL_INVOICE_KHUSUS_OWNER", 403, "Hanya owner yang boleh membatalkan invoice. Minta owner membatalkan invoice ini."],
  ["ORDER_STATUS_DIRECT_WRITE_FORBIDDEN", 403, "Status order tidak boleh diubah langsung lewat tombol ubah status. Muat ulang halaman lalu gunakan aksi perubahan status."],
  ["ORDER_FIELD_FORBIDDEN", 403, "Role Anda tidak boleh mengubah field order ini. Hanya owner yang dapat mengubah field tersebut."],
  ["WARRANTY_DURATION_REQUIRED", 422, "Durasi garansi wajib diisi 1–3650 hari saat unit diambil. Isi 1–3650 hari lalu simpan lagi."],
  ["EQUIPMENT_CHANGED", 422, "Perlengkapan order berubah sejak halaman dibuka. Muat ulang order lalu simpan lagi."],
  ["INVOICE_NOT_PAID", 422, "Invoice belum lunas atau belum dibuat. Buat atau lunasi invoice dulu sebelum menyerahkan unit."],
  ["STOK_TIDAK_CUKUP", 422, "Stok sparepart tidak cukup untuk jumlah keluar. Tambah stok masuk dulu lalu coba lagi."],
  ["STOCK_MUTATION_FORBIDDEN", 403, "Role Anda tidak boleh mencatat pergerakan stok. Catat stok lewat akun owner atau admin berwenang."],
  ["SPAREPART_NOT_FOUND", 404, "Sparepart tidak ditemukan. Muat ulang daftar sparepart lalu pilih lagi."],
  ["TICKET_SEQUENCE_EXHAUSTED", 500, "Nomor tiket bulan ini habis. Hubungi pengembang untuk menaikkan batas urutan tiket."],
  ["ROW_IMMUTABLE", 403, "Data riwayat tidak bisa diubah atau dihapus. Buat data koreksi baru alih-alih mengubah riwayat."],
  ["JADWAL_WAJIB_DIISI", 422, "Jadwal wajib diisi. Isi tanggal dan jam lalu simpan lagi."],
  ["AKSES_DITOLAK", 403, "Akses ditolak. Minta owner memberi izin untuk aksi ini."],
  ["KATEGORI_TIDAK_DITEMUKAN", 404, "Kategori tidak ditemukan. Muat ulang halaman sparepart lalu pilih kategori yang masih ada."],
  ["KATEGORI_TERAKHIR", 409, "Minimal satu kategori harus tersisa. Tambah kategori lain dulu sebelum menghapus kategori terakhir."],
  ["KATEGORI_MASIH_DIPAKAI", 409, "Kategori masih dipakai sparepart. Pilih kategori tujuan untuk memindahkan sparepart lalu hapus lagi."],
  ["KATEGORI_TUJUAN_TIDAK_VALID", 422, "Kategori tujuan tidak ditemukan. Pilih kategori lain lalu coba lagi."],
  ["ORDER_NOT_FOUND", 404, "Order tidak ditemukan. Muat ulang daftar order lalu coba lagi."],
  ["STATUS_UNCHANGED", 422, "Status order sudah sama dengan status sekarang. Pilih status lain yang tersedia."],
];

const PHRASE_RULES: Array<[string, number, string]> = [
  ["Booking tidak ditemukan", 404, "Booking tidak ditemukan. Muat ulang daftar booking lalu pilih lagi."],
  ["Booking ini sudah menjadi tiket.", 409, "Booking ini sudah menjadi tiket. Buka order terkait untuk melanjutkan."],
  ["Booking sudah dibatalkan.", 409, "Booking sudah dibatalkan. Buat booking baru bila pelanggan masih ingin servis."],
  ["Booking harus dikonfirmasi dulu.", 409, "Booking harus dikonfirmasi dulu. Konfirmasi booking lalu coba lagi."],
  ["Hanya owner yang boleh menyetujui tarif.", 403, "Hanya owner yang boleh menyetujui tarif. Minta owner meninjau pengajuan ini."],
  ["Pengajuan tidak ditemukan", 404, "Pengajuan tarif tidak ditemukan. Muat ulang daftar tarif lalu coba lagi."],
  ["Pengajuan ini sudah diproses.", 409, "Pengajuan ini sudah diproses. Muat ulang daftar tarif untuk melihat hasilnya."],
  ["Tarif sudah tidak ada.", 404, "Tarif sudah tidak ada. Buat pengajuan baru untuk tarif ini."],
  ["Label tarif untuk perangkat ini sudah dipakai.", 409, "Label tarif untuk perangkat ini sudah dipakai. Pilih label lain atau perangkat berbeda."],
  ["Anda tidak punya akses mengubah tarif.", 403, "Anda tidak punya akses mengubah tarif. Minta owner mengubah tarif ini."],
  ["Sudah ada pengajuan menunggu untuk tarif ini.", 409, "Sudah ada pengajuan menunggu untuk tarif ini. Tunggu owner memproses pengajuan sebelumnya."],
];

const CONSTRAINT_RULES: Array<[string, string]> = [
  ["stock_movements_quantity_check", "Jumlah pergerakan stok harus lebih dari 0. Perbaiki jumlah lalu simpan lagi."],
  ["spareparts_sku_unique", "SKU sparepart sudah dipakai. Gunakan SKU lain lalu simpan lagi."],
  ["sparepart_categories_name_unique", "Nama kategori sudah dipakai. Pilih nama lain lalu simpan lagi."],
  ["sparepart_categories_name_lower_idx", "Nama kategori sudah dipakai. Pilih nama lain lalu simpan lagi."],
  ["sparepart_categories_code_unique", "Kode kategori sudah dipakai. Pilih kode lain lalu simpan lagi."],
  ["sparepart_categories_name_length", "Nama kategori harus 1–80 karakter. Perbaiki nama lalu simpan lagi."],
  ["sparepart_categories_code_format", "Kode kategori harus 2–6 huruf kapital (A–Z). Perbaiki kode lalu simpan lagi."],
  ["spareparts_category_fkey", "Kategori masih dipakai atau tidak ada di daftar kategori. Pindahkan sparepart terkait atau pilih kategori yang tersedia lalu coba lagi."],
  ["customers_phone_unique", "Nomor HP pelanggan sudah terdaftar. Cari pelanggan lama atau gunakan nomor lain."],
  ["customers_phone_format", "Nomor HP harus 8–15 digit angka. Perbaiki nomor HP lalu simpan lagi."],
  ["customers_full_name_length", "Nama pelanggan harus 2–120 karakter. Perbaiki nama lalu simpan lagi."],
  ["profiles_full_name_length", "Nama staf maksimal 120 karakter. Perbaiki nama lalu simpan lagi."],
  ["devices_brand_length", "Merek perangkat harus 1–80 karakter. Perbaiki merek lalu simpan lagi."],
  ["service_orders_complaint_length", "Keluhan minimal 3 karakter. Lengkapi keluhan lalu simpan lagi."],
  ["service_rates_unique", "Label tarif untuk perangkat ini sudah dipakai. Pilih label lain atau perangkat berbeda."],
  ["rate_proposals_pending_unique", "Sudah ada pengajuan menunggu untuk tarif ini. Tunggu owner memproses pengajuan sebelumnya."],
  ["service_orders_ticket_unique", "Nomor tiket sudah dipakai. Muat ulang halaman lalu buat ulang order."],
  ["service_orders_ticket_format", "Format nomor tiket tidak valid. Muat ulang halaman lalu buat ulang order."],
  ["service_warranties_order_unique", "Order ini sudah punya data garansi. Muat ulang halaman lalu edit garansi yang ada."],
  ["invoices_order_unique", "Order ini sudah punya invoice. Buka invoice yang ada dari menu Invoice."],
];

/**
 * Menerjemahkan error PostgREST/Supabase menjadi respons HTTP yang konsisten.
 * Hanya kode yang dikenal dipetakan ke pesan Indonesia; sisanya dicatat ke log
 * server dan klien hanya menerima pesan umum (jangan bocorkan teks DB).
 */
export function dbErrorInfo(
  error: { message: string; code?: string | null } | null,
): { status: number; message: string } | null {
  if (!error) return null;
  const raw = error.message ?? "";

  const transition = raw.match(/TRANSISI_STATUS_TIDAK_VALID:\s*(\w+)\s+ke\s+(\w+)/);
  if (transition) {
    const from = STATUS_LABELS[transition[1]];
    const to = STATUS_LABELS[transition[2]];
    return {
      status: 422,
      message:
        from && to
          ? `Status tidak bisa berpindah dari ${from} ke ${to}. Muat ulang halaman lalu pilih status yang tersedia.`
          : "Transisi status tidak valid. Muat ulang halaman lalu pilih status yang tersedia.",
    };
  }

  for (const [token, status, message] of TOKEN_RULES) {
    if (raw.includes(token)) return { status, message };
  }
  for (const [phrase, status, message] of PHRASE_RULES) {
    if (raw.includes(phrase)) return { status, message };
  }

  if (error.code === "23505" || error.code === "23514" || error.code === "23503") {
    for (const [constraint, message] of CONSTRAINT_RULES) {
      if (raw.includes(constraint)) {
        return { status: error.code === "23514" ? 422 : 409, message };
      }
    }
  }

  const known: Record<string, [number, string]> = {
    "23505": [409, "Data sudah ada (duplikat). Periksa nilai unik lalu simpan lagi."],
    "23503": [409, "Data masih dipakai oleh data lain. Hapus atau lepaskan relasinya dulu."],
    "23514": [422, "Data melanggar aturan validasi. Periksa isian lalu simpan lagi."],
    "42501": [403, "Akses ditolak. Minta owner memberi izin untuk aksi ini."],
    P0002: [404, "Data tidak ditemukan. Muat ulang halaman lalu coba lagi."],
    P0001: [409, "Perubahan ditolak oleh aturan data. Periksa isian lalu coba lagi."],
    PGRST116: [404, "Data tidak ditemukan. Muat ulang halaman lalu coba lagi."],
    "22023": [422, "Perubahan tidak valid. Periksa isian lalu simpan lagi."],
  };

  const mapped = error.code ? known[error.code] : undefined;
  if (mapped) return { status: mapped[0], message: mapped[1] };

  console.error("[db]", error);
  return {
    status: 400,
    message:
      "Aplikasi gagal memproses data karena kendala server. Coba lagi beberapa saat lagi; bila berulang, kirim waktu kejadian ke pengembang.",
  };
}

export function dbErrorMessage(
  error: { message: string; code?: string | null } | null,
): string | null {
  return dbErrorInfo(error)?.message ?? null;
}

export function dbErrorResponse(
  error: { message: string; code?: string | null } | null,
): NextResponse | null {
  const info = dbErrorInfo(error);
  return info ? jsonError(info.message, info.status) : null;
}

export function storageErrorResponse(
  error: {
    message?: string;
    status?: number;
    statusCode?: string | number;
    code?: string;
  } | null,
  bucket: string,
): NextResponse | null {
  if (!error) return null;
  const raw = error.message ?? "";
  const code = Number(error.status ?? error.statusCode);

  if (raw.toLowerCase().includes("bucket not found") || error.code === "NoSuchBucket") {
    return jsonError(
      `Bucket storage "${bucket}" belum ada. Buat bucket itu di Supabase Storage lalu coba unggah lagi.`,
      500,
    );
  }
  if (code === 401 || code === 403) {
    return jsonError(
      `Akses ke bucket "${bucket}" ditolak. Periksa kebijakan bucket dan kunci server lalu coba unggah lagi.`,
      403,
    );
  }
  if (code === 413 || raw.toLowerCase().includes("payload too large")) {
    return jsonError(
      `Ukuran foto terlalu besar untuk bucket "${bucket}". Kompres foto lalu unggah lagi.`,
      413,
    );
  }
  if (code === 404) {
    return jsonError(
      `Berkas foto tidak ditemukan di bucket "${bucket}". Muat ulang halaman lalu coba lagi.`,
      404,
    );
  }
  if (code === 415 || raw.toLowerCase().includes("mime")) {
    return jsonError(
      `Format foto tidak didukung bucket "${bucket}". Pakai JPG, PNG, atau WebP lalu unggah lagi.`,
      415,
    );
  }

  console.error("[storage]", bucket, error);
  return jsonError(
    `Gagal memproses berkas foto di storage "${bucket}". Coba unggah lagi beberapa saat lagi.`,
    500,
  );
}

export function getClientIp(request: Request): string {
  // Vercel menimpa x-forwarded-for dan tidak meneruskan IP dari klien, jadi
  // nilainya tidak bisa dipalsukan selama deploy di Vercel (ARCHITECTURE.md).
  // Hosting lain wajib memastikan proxy tepercaya menyetel header ini sendiri.
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }

  return request.headers.get("x-real-ip") ?? "unknown";
}
