import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  dbErrorResponse,
  getClientIp,
  parseBody,
  parseQuery,
  storageErrorResponse,
} from "./http";

async function read(response: Response) {
  return (await response.json()) as {
    error: { message: string; details?: unknown };
  };
}

describe("dbErrorResponse token SQL", () => {
  const tokens: Array<[string, number, string, string]> = [
    ["ORDER_NOT_FOUND", 404, "Order tidak ditemukan", "Muat ulang"],
    ["STATUS_UNCHANGED", 422, "Status order sudah sama", "Pilih status lain"],
    ["EQUIPMENT_CHANGED", 422, "Perlengkapan order berubah", "Muat ulang order"],
    ["INVOICE_NOT_PAID", 422, "Invoice belum lunas atau belum dibuat", "Buat atau lunasi invoice"],
    ["ORDER_FIELD_FORBIDDEN", 403, "field order", "owner"],
    ["ORDER_STATUS_DIRECT_WRITE_FORBIDDEN", 403, "tombol ubah status", "Muat ulang halaman"],
    ["WARRANTY_DURATION_REQUIRED", 422, "Durasi garansi", "Isi 1–3650"],
    ["BATAL_ORDER_KHUSUS_OWNER", 403, "membatalkan order", "Minta owner"],
    ["BATAL_INVOICE_KHUSUS_OWNER", 403, "membatalkan invoice", "Minta owner"],
    ["INVOICE_DRAFT_TIDAK_BOLEH_PUNYA_PEMBAYARAN", 422, "Invoice draft", "Kirim invoice"],
    ["INVOICE_TERKIRIM_SUDAH_LUNAS", 422, "sudah terbayar penuh", "batalkan pembayaran"],
    ["INVOICE_LUNAS_BELUM_DIBAYAR_PENUH", 422, "belum dibayar penuh", "Catat pembayaran"],
    ["INVOICE_BELUM_TERKIRIM", 422, "hanya bisa dicatat untuk invoice berstatus terkirim", "Kirim invoice dulu"],
    ["PEMBAYARAN_MELEBIHI_SISA", 422, "melebihi sisa tagihan", "Periksa kembali nominal"],
    ["INVOICE_BATAL_TIDAK_BOLEH_DIUBAH", 422, "Item invoice batal tidak bisa diubah", "membuat invoice baru"],
    ["INVOICE_LUNAS_TIDAK_BOLEH_DIUBAH", 422, "sudah lunas", "Minta owner"],
    ["STOK_TIDAK_CUKUP", 422, "Stok sparepart tidak cukup", "Tambah stok masuk"],
    ["STOCK_MUTATION_FORBIDDEN", 403, "pergerakan stok", "Catat stok"],
    ["SPAREPART_NOT_FOUND", 404, "Sparepart tidak ditemukan", "Muat ulang"],
    ["TICKET_SEQUENCE_EXHAUSTED", 500, "Nomor tiket bulan ini habis", "Hubungi pengembang"],
    ["ROW_IMMUTABLE", 403, "Data riwayat tidak bisa diubah", "Buat data koreksi baru"],
    ["AKSES_DITOLAK", 403, "Akses ditolak", "Minta owner memberi izin"],
    ["KATEGORI_TIDAK_DITEMUKAN", 404, "Kategori tidak ditemukan", "Muat ulang halaman sparepart"],
    ["KATEGORI_TERAKHIR", 409, "Minimal satu kategori harus tersisa", "Tambah kategori lain dulu"],
    ["KATEGORI_MASIH_DIPAKAI", 409, "Kategori masih dipakai sparepart", "Pilih kategori tujuan"],
    ["KATEGORI_TUJUAN_TIDAK_VALID", 422, "Kategori tujuan tidak ditemukan", "Pilih kategori lain"],
  ];

  for (const [token, status, cause, action] of tokens) {
    it(`token ${token}`, async () => {
      const response = dbErrorResponse({ code: "99999", message: token });
      expect(response?.status).toBe(status);
      const message = (await read(response!)).error.message;
      expect(message).toContain(cause);
      expect(message).toContain(action);
    });
  }

  it("memetakan pesan booking dan tarif yang tidak memakai token", async () => {
    const phrases: Array<[string, number, string]> = [
      ["Booking tidak ditemukan", 404, "Muat ulang daftar booking"],
      ["Booking ini sudah menjadi tiket.", 409, "Buka order terkait"],
      ["Booking sudah dibatalkan.", 409, "Buat booking baru"],
      ["Booking harus dikonfirmasi dulu.", 409, "Konfirmasi booking"],
      ["JADWAL_WAJIB_DIISI", 422, "Isi tanggal dan jam"],
      ["Hanya owner yang boleh menyetujui tarif.", 403, "Minta owner"],
      ["Pengajuan tidak ditemukan", 404, "Muat ulang daftar tarif"],
      ["Pengajuan ini sudah diproses.", 409, "Muat ulang daftar tarif"],
      ["Tarif sudah tidak ada.", 404, "Buat pengajuan baru"],
      ["Label tarif untuk perangkat ini sudah dipakai.", 409, "Pilih label lain atau perangkat berbeda"],
      ["Anda tidak punya akses mengubah tarif.", 403, "Minta owner"],
      ["Sudah ada pengajuan menunggu untuk tarif ini.", 409, "Tunggu owner"],
    ];
    for (const [message, status, action] of phrases) {
      const response = dbErrorResponse({ code: "P0001", message });
      expect(response?.status).toBe(status);
      expect((await read(response!)).error.message).toContain(action);
    }
  });
});

describe("dbErrorResponse constraint, transisi, dan fallback", () => {
  it("memetakan constraint spesifik", async () => {
    const sku = dbErrorResponse({
      code: "23505",
      message: 'duplicate key value violates unique constraint "spareparts_sku_unique"',
    });
    expect((await read(sku!)).error.message).toContain("SKU sparepart sudah dipakai");

    const stock = dbErrorResponse({
      code: "23514",
      message: 'new row for relation "stock_movements" violates check constraint "stock_movements_quantity_check"',
    });
    expect(stock?.status).toBe(422);
    expect((await read(stock!)).error.message).toContain("Jumlah pergerakan stok");

    const categoryName = dbErrorResponse({
      code: "23505",
      message: 'duplicate key value violates unique constraint "sparepart_categories_name_unique"',
    });
    expect(categoryName?.status).toBe(409);
    expect((await read(categoryName!)).error.message).toContain("Nama kategori sudah dipakai");

    const categoryCode = dbErrorResponse({
      code: "23505",
      message: 'duplicate key value violates unique constraint "sparepart_categories_code_unique"',
    });
    expect(categoryCode?.status).toBe(409);
    expect((await read(categoryCode!)).error.message).toContain("Kode kategori sudah dipakai");

    const categoryFormat = dbErrorResponse({
      code: "23514",
      message: 'violates check constraint "sparepart_categories_code_format"',
    });
    expect(categoryFormat?.status).toBe(422);
    expect((await read(categoryFormat!)).error.message).toContain("2–6 huruf kapital");

    const categoryUsed = dbErrorResponse({
      code: "23503",
      message: 'violates foreign key constraint "spareparts_category_fkey"',
    });
    expect(categoryUsed?.status).toBe(409);
    expect((await read(categoryUsed!)).error.message).toContain("Kategori masih dipakai");
  });

  it("menampilkan nama status ramah untuk transisi", async () => {
    const response = dbErrorResponse({
      code: "22023",
      message: "TRANSISI_STATUS_TIDAK_VALID: selesai ke dikerjakan",
    });
    expect(response?.status).toBe(422);
    expect((await read(response!)).error.message).toBe(
      "Status tidak bisa berpindah dari Selesai ke Dikerjakan. Muat ulang halaman lalu pilih status yang tersedia.",
    );
  });

  it("transisi dengan status tak dikenal memakai pesan umum", async () => {
    const response = dbErrorResponse({
      code: "22023",
      message: "TRANSISI_STATUS_TIDAK_VALID: aneh ke lain",
    });
    expect((await read(response!)).error.message).toBe(
      "Transisi status tidak valid. Muat ulang halaman lalu pilih status yang tersedia.",
    );
  });

  it("fallback kode dikenal menyebut langkah", async () => {
    const duplicate = dbErrorResponse({ code: "23505", message: "duplicate" });
    expect(duplicate?.status).toBe(409);
    expect((await read(duplicate!)).error.message).toContain("Periksa nilai unik");
  });

  it("kode tak dikenal: log detail, klien hanya pesan umum", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = dbErrorResponse({
      code: "XX000",
      message: 'relation "customers" does not exist',
    });
    expect(response?.status).toBe(400);
    const body = await read(response!);
    expect(JSON.stringify(body)).not.toContain("customers");
    expect(body.error.message).toContain("Coba lagi");
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("tanpa error mengembalikan null", () => {
    expect(dbErrorResponse(null)).toBeNull();
  });
});

describe("validasi server", () => {
  const schema = z.strictObject({
    name: z.string().trim().min(2).max(20),
    email: z.email(),
    phone: z.string().min(1, "Nomor HP wajib diisi"),
    extra: z.string(),
  });

  it("parseBody menyebut kolom pertama dan langkah perbaikan", async () => {
    const request = new Request("http://local", {
      method: "POST",
      body: JSON.stringify({ name: "A", email: "x", phone: "" }),
    });
    const result = await parseBody(request, schema);
    expect("error" in result).toBe(true);
    if (!("error" in result)) return;
    const body = await read(result.error);
    expect(result.error.status).toBe(422);
    expect(body.error.message).toBe(
      "Validasi gagal pada name: minimal 2 karakter. Perbaiki isian lalu simpan lagi.",
    );
    expect(body.error.details).toEqual(
      expect.arrayContaining([{ path: "name", message: expect.any(String) }]),
    );
  });

  it("memakai pesan kustom dan memetakan email", async () => {
    const missingPhone = new Request("http://local", {
      method: "POST",
      body: JSON.stringify({ name: "Budi", email: "a@b.co" }),
    });
    const phoneResult = await parseBody(missingPhone, schema);
    if ("error" in phoneResult) {
      expect((await read(phoneResult.error)).error.message).toContain("wajib diisi");
    }

    const badEmail = new Request("http://local", {
      method: "POST",
      body: JSON.stringify({ name: "Budi", email: "salah", phone: "0812" }),
    });
    const emailResult = await parseBody(badEmail, schema);
    if ("error" in emailResult) {
      expect((await read(emailResult.error)).error.message).toBe(
        "Validasi gagal pada email: email tidak valid. Perbaiki isian lalu simpan lagi.",
      );
    }
  });

  it("parseQuery menyebut parameter yang salah", async () => {
    const request = new Request("http://local?limit=0");
    const result = parseQuery(request, z.strictObject({ limit: z.coerce.number().min(1) }));
    expect("error" in result).toBe(true);
    if (!("error" in result)) return;
    const body = await read(result.error);
    expect(body.error.message).toBe(
      "Validasi gagal pada limit: nilai minimal 1. Perbaiki parameter URL lalu muat ulang.",
    );
  });
});

describe("getClientIp", () => {
  it("mengambil IP klien pertama dari x-forwarded-for (Vercel)", () => {
    const request = new Request("http://local", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    expect(getClientIp(request)).toBe("203.0.113.10");
  });

  it("memakai x-real-ip bila x-forwarded-for tidak ada", () => {
    const request = new Request("http://local", {
      headers: { "x-real-ip": "198.51.100.7" },
    });
    expect(getClientIp(request)).toBe("198.51.100.7");
  });

  it("mengembalikan unknown tanpa header IP", () => {
    expect(getClientIp(new Request("http://local"))).toBe("unknown");
  });
});

describe("storageErrorResponse", () => {
  it("memetakan bucket belum ada dengan nama bucket", async () => {
    const response = storageErrorResponse(
      { message: "Bucket not found", statusCode: "404", code: "NoSuchBucket" },
      "service-photos",
    );
    expect(response?.status).toBe(500);
    const body = await read(response!);
    expect(body.error.message).toContain("service-photos");
    expect(body.error.message).toContain("Buat bucket");
  });

  it("memetakan akses ditolak dan ukuran berlebih", async () => {
    const denied = storageErrorResponse({ message: "Access denied", statusCode: "403" }, "galeri");
    expect(denied?.status).toBe(403);
    expect((await read(denied!)).error.message).toContain("kebijakan bucket");

    const big = storageErrorResponse({ message: "Payload too large", status: 413 }, "galeri");
    expect(big?.status).toBe(413);
    expect((await read(big!)).error.message).toContain("Kompres");
  });

  it("error storage tak dikenal tidak membocorkan pesan mentah", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = storageErrorResponse(
      { message: "internal s3 endpoint secret rejected", status: 500 },
      "galeri",
    );
    const body = JSON.stringify(await read(response!));
    expect(body).not.toContain("secret");
    expect(body).toContain("Coba unggah lagi");
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
