# Perbaikan 8 Temuan Dashboard Admin — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menutup delapan temuan audit dashboard admin: pembayaran bisa melebihi sisa tagihan, item/pengaturan invoice bisa diubah setelah lunas/non-draft, langkah status order tidak tervalidasi di server, laporan jasa vs sparepart tidak mengalokasikan diskon/PPh 21, update staf tidak atomik, error overview ditelan, hapus lampiran tidak konsisten, dan sparepart terbatas 200 baris.

**Architecture:** Aturan yang menyangkut integritas data ditegakkan di PostgreSQL lewat migrasi baru (`047`–`050`) memakai pola trigger/RPC yang sudah ada. Route Handler menegakkan aturan yang bergantung pada field request (`invoiceSettingsLockedError`, `orderStatusStepError`), lalu UI hanya menampilkan/memvalidasi lebih awal. Helper murni baru diuji Vitest tanpa database.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind v4, Supabase (PostgreSQL + RLS), zod, Vitest.

**Keputusan produk yang sudah dikunci:**
- Kelebihan bayar ditolak di server **dan** UI (422, seluruh baris pembayaran divalidasi sebelum disimpan).
- Item invoice boleh diubah saat `draft` dan `terkirim`; ditolak saat `lunas` dan `batal`.
- Pengaturan invoice (`discount_amount`, `pph21_enabled`, `due_at`) terkunci setelah bukan `draft`; `notes` tetap boleh diubah.
- Laporan mengalokasikan diskon & PPh 21 secara proporsional (netto) ke kategori jasa dan sparepart.
- Kedelapan temuan masuk scope.

## Global Constraints

- Komentar kode dan copy UI berbahasa Indonesia.
- Migrasi baru bernomor urut `047`–`050`; migrasi lama `001`–`046` tidak diubah.
- Semua Route Handler admin wajib `getStaffSession()` → `requirePermission()` → `parseBody`/`parseQuery` → `dbErrorResponse`/`jsonOk`/`jsonError`.
- Klien admin memakai `apiRequest()`; jangan fetch mentah.
- Test murni colocated `*.test.ts` (node), tanpa database.
- Jangan commit, push, atau deploy kecuali diminta eksplisit. Ganti langkah "commit" dengan checkpoint review diff.
- Urutan deploy: migrasi `047`–`050` dulu, baru kode.
- Verifikasi per task: `npx vitest run <file>`, `npx tsc --noEmit`, `npx eslint .`; verifikasi akhir ditambah `npm test` dan `npm run build`.

## Review Focus

- Pembayaran paralel pada invoice yang sama tidak bisa melebihi total: trigger mengunci baris invoice `FOR UPDATE`. Cek SQL Task 1.
- Insert/update/delete item pada invoice `lunas` ditolak; item pada `draft`/`terkirim` tetap bisa. Hapus invoice `lunas` oleh owner lewat cascade tetap jalan. Cek SQL Task 2.
- PATCH invoice `terkirim`/`lunas` berisi `discount_amount`/`pph21_enabled`/`due_at` ditolak 422; `notes` saja tetap boleh. Test Task 2.
- POST status `dikerjakan` tanpa `approval: true`, `menunggu_persetujuan` tanpa diagnosa/nominal valid, atau `menunggu_sparepart` tanpa catatan ditolak 422. Test Task 3.
- `serviceRevenue + sparepartRevenue === totalAmount` untuk setiap invoice beritem; `serviceProfit + sparepartProfit === profit`. Test Task 4.
- Update role + izin staf gagal sebagian = rollback seluruhnya. Cek SQL Task 5.
- Query overview gagal tidak lagi tampil sebagai 0/kosong. Task 6.
- Hapus lampiran: baris metadata hilang lebih dulu; kegagalan storage hanya dicatat log. Task 7.
- Sparepart: cari/filter/paginasi di server; statistik tetap seluruh data; aksi baris memakai data halaman aktif. Task 8.

---

### Task 1: Tolak pembayaran melebihi sisa tagihan (#1)

**Files:**
- Create: `supabase/migrations/047_guard_payment_overpay.sql`
- Create: `lib/admin/payment.ts`
- Create: `lib/admin/payment.test.ts`
- Modify: `lib/supabase/http.ts`
- Modify: `lib/supabase/http.test.ts`
- Modify: `app/admin/(dashboard)/invoice/[id]/invoice-detail-manager.tsx`

**Interfaces:**
- Produces: `paymentRowsError(remaining: number, amounts: number[]): string | null` di `lib/admin/payment.ts`.
- Produces token DB `PEMBAYARAN_MELEBIHI_SISA` (errcode `22023`) yang dipetakan `dbErrorResponse` ke 422.

- [ ] **Step 1: Tulis test helper pembayaran**

Buat `lib/admin/payment.test.ts`:

```ts
import { describe, expect, it } from "vitest";

import { paymentRowsError } from "./payment";

describe("paymentRowsError", () => {
  it("menerima total yang sama dengan sisa tagihan", () => {
    expect(paymentRowsError(150_000, [100_000, 50_000])).toBeNull();
  });

  it("menerima total di bawah sisa tagihan", () => {
    expect(paymentRowsError(150_000, [50_000])).toBeNull();
  });

  it("menolak total semua baris yang melebihi sisa", () => {
    expect(paymentRowsError(150_000, [100_000, 60_000])).toBe(
      "Total pembayaran melebihi sisa tagihan. Periksa kembali nominal yang dicatat.",
    );
  });

  it("menerima array kosong", () => {
    expect(paymentRowsError(100_000, [])).toBeNull();
  });
});
```

Jalankan: `npx vitest run lib/admin/payment.test.ts` — harus gagal karena modul belum ada.

- [ ] **Step 2: Buat helper murni**

Buat `lib/admin/payment.ts`:

```ts
/** Pesan kesalahan bila total baris pembayaran melebihi sisa tagihan. */
export function paymentRowsError(
  remaining: number,
  amounts: number[],
): string | null {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  if (total > Math.max(remaining, 0)) {
    return "Total pembayaran melebihi sisa tagihan. Periksa kembali nominal yang dicatat.";
  }
  return null;
}
```

Rename test: `npx vitest run lib/admin/payment.test.ts` — hijau.

- [ ] **Step 3: Tambah token error di http**

Modifikasi `lib/supabase/http.ts` `TOKEN_RULES`, setelah entri `INVOICE_BELUM_TERKIRIM`:

```ts
["PEMBAYARAN_MELEBIHI_SISA", 422, "Total pembayaran melebihi sisa tagihan invoice. Periksa kembali nominal yang dicatat."],
```

Tambahkan test di `lib/supabase/http.test.ts` di blok `TOKEN_RULES` yang sudah ada (ikuti pola array token di file itu):

```ts
["PEMBAYARAN_MELEBIHI_SISA", 422, "melebihi sisa tagihan", "Periksa kembali nominal"],
```

Jalankan: `npx vitest run lib/supabase/http.test.ts` — hijau.

- [ ] **Step 4: Buat migrasi guard pembayaran**

Buat `supabase/migrations/047_guard_payment_overpay.sql`:

```sql
-- 047: tolak pembayaran yang melebihi sisa tagihan invoice.
-- Baris invoice dikunci FOR UPDATE agar insert paralel tidak lolos bersamaan.
begin;

create or replace function public.guard_payment_invoice_status()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_invoice public.invoices%rowtype;
  v_available bigint;
begin
  select * into v_invoice
  from public.invoices
  where id = new.invoice_id
  for update;

  if not found then
    raise exception 'INVOICE_BELUM_TERKIRIM' using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    if v_invoice.status is distinct from 'terkirim' then
      raise exception 'INVOICE_BELUM_TERKIRIM' using errcode = '22023';
    end if;
    v_available := v_invoice.total_amount - v_invoice.paid_amount;
  elsif new.invoice_id is distinct from old.invoice_id then
    if v_invoice.status is distinct from 'terkirim' then
      raise exception 'INVOICE_BELUM_TERKIRIM' using errcode = '22023';
    end if;
    v_available := v_invoice.total_amount - v_invoice.paid_amount;
  else
    -- Koreksi nominal oleh owner: sisa dihitung tanpa nominal lama baris ini.
    v_available := v_invoice.total_amount - v_invoice.paid_amount + old.amount;
  end if;

  if new.amount > v_available then
    raise exception 'PEMBAYARAN_MELEBIHI_SISA' using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists payments_require_sent_invoice on public.payments;
create trigger payments_require_sent_invoice
before insert or update of amount, invoice_id on public.payments
for each row execute function public.guard_payment_invoice_status();

commit;
```

- [ ] **Step 5: Validasi semua baris di UI sebelum menyimpan**

Di `app/admin/(dashboard)/invoice/[id]/invoice-detail-manager.tsx`, impor:

```ts
import { paymentRowsError } from "@/lib/admin/payment";
```

Di `handleAddPayment` (setelah cek `rows.some(...)` minimal Rp1 dan sebelum `setPaymentBusy(true)`), tambahkan:

```ts
const overpayError = paymentRowsError(
  remaining,
  rows.map((row) => row.amount),
);
if (overpayError) {
  setPaymentError(overpayError);
  return;
}
```

Peringatan `remaining < 0` yang sudah ada tetap dipertahankan untuk data lama. Route `app/api/admin/invoices/[id]/payments/route.ts` tidak perlu diubah: error trigger dipetakan `dbErrorResponse`.

- [ ] **Step 6: Verifikasi**

Run: `npx vitest run lib/admin/payment.test.ts lib/supabase/http.test.ts`
Run: `npx tsc --noEmit`
Run: `npx eslint .`

Checklist SQL setelah migrasi diterapkan (dalam transaksi yang di-rollback):
- Dua insert pembayaran yang totalnya melebihi `total_amount` → insert kedua ditolak `PEMBAYARAN_MELEBIHI_SISA`.
- Insert pembayaran pas sama dengan sisa → diterima dan invoice menjadi `lunas`.
- Owner menurunkan nominal pembayaran pada invoice `lunas` → diterima dan invoice kembali `terkirim`.

---

### Task 2: Kunci item invoice `lunas` dan pengaturan invoice non-draft (#2)

**Files:**
- Create: `supabase/migrations/048_guard_invoice_item_locked.sql`
- Modify: `lib/supabase/http.ts`
- Modify: `lib/supabase/http.test.ts`
- Modify: `lib/admin/status-flow.ts`
- Modify: `lib/admin/status-flow.test.ts`
- Modify: `app/api/admin/invoices/[id]/route.ts`

**Interfaces:**
- Produces: `DRAFT_ONLY_INVOICE_FIELDS` dan `invoiceSettingsLockedError(status, fields)` di `lib/admin/status-flow.ts`.
- Produces token DB `INVOICE_LUNAS_TIDAK_BOLEH_DIUBAH` (errcode `22023`).

- [ ] **Step 1: Tulis test dulu**

Di `lib/supabase/http.test.ts`, tambah token:

```ts
["INVOICE_LUNAS_TIDAK_BOLEH_DIUBAH", 422, "sudah lunas", "Minta owner"],
```

Di `lib/admin/status-flow.test.ts`, impor `invoiceSettingsLockedError` dan tambah describe:

```ts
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
```

Run: `npx vitest run lib/admin/status-flow.test.ts lib/supabase/http.test.ts` — gagal dulu.

- [ ] **Step 2: Tambah token error**

Di `lib/supabase/http.ts` `TOKEN_RULES`, setelah `INVOICE_BATAL_TIDAK_BOLEH_DIUBAH`:

```ts
["INVOICE_LUNAS_TIDAK_BOLEH_DIUBAH", 422, "Item invoice sudah lunas sehingga tidak bisa diubah atau dihapus. Minta owner menghapus pembayaran bila item perlu dikoreksi."],
```

- [ ] **Step 3: Tambah helper di status-flow**

Di `lib/admin/status-flow.ts` (dekat alur invoice), tambahkan:

```ts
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
```

Run test Task 2 Step 1 — hijau.

- [ ] **Step 4: Buat migrasi guard item invoice**

Buat `supabase/migrations/048_guard_invoice_item_locked.sql`:

```sql
-- 048: item invoice hanya boleh berubah saat draft/terkirim.
-- Termasuk DELETE; cascade hapus invoice (baris induk sudah tidak ada saat
-- trigger anak jalan) tidak boleh ikut terblokir.
begin;

create or replace function public.guard_invoice_item_mutable()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_invoice_id uuid;
  v_status public.invoice_status;
begin
  v_invoice_id := case
    when tg_op = 'DELETE' then old.invoice_id
    else new.invoice_id
  end;

  select status into v_status
  from public.invoices
  where id = v_invoice_id;

  if v_status = 'batal' then
    raise exception 'INVOICE_BATAL_TIDAK_BOLEH_DIUBAH' using errcode = '22023';
  end if;

  if v_status = 'lunas' then
    raise exception 'INVOICE_LUNAS_TIDAK_BOLEH_DIUBAH' using errcode = '22023';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

drop trigger if exists invoice_items_mutable on public.invoice_items;
create trigger invoice_items_mutable
before insert or update or delete on public.invoice_items
for each row execute function public.guard_invoice_item_mutable();

commit;
```

Catatan: bila checklist SQL menunjukkan hapus invoice `lunas` (cascade) ikut tertolak, keluarkan `delete` dari trigger dan pindahkan pengecekan status `lunas`/`batal` ke Route Handler `app/api/admin/invoice-items/[id]/route.ts` (DELETE) sebelum menghapus baris. Jangan biarkan owner kehilangan kemampuan menghapus invoice.

- [ ] **Step 5: Tegakkan pengaturan invoice di PATCH**

Di `app/api/admin/invoices/[id]/route.ts`:
- Impor `DRAFT_ONLY_INVOICE_FIELDS`, `invoiceSettingsLockedError` dari `@/lib/admin/status-flow`.
- Ganti kondisi `if (body.data.status !== undefined)` (baris 59) menjadi blok yang juga berjalan bila body memuat field pengaturan:

```ts
const touchesDraftOnlyFields = Object.keys(body.data).some((key) =>
  (DRAFT_ONLY_INVOICE_FIELDS as readonly string[]).includes(key),
);

if (body.data.status !== undefined || touchesDraftOnlyFields) {
  const { data: current, error: currentError } = await supabase
    .from("invoices")
    .select("status")
    .eq("id", parsedId.data)
    .maybeSingle<{ status: InvoiceStatus }>();

  const currentMapped = dbErrorResponse(currentError);
  if (currentMapped) return currentMapped;
  if (!current) {
    return jsonError(
      "Invoice tidak ditemukan. Muat ulang daftar invoice lalu pilih invoice yang masih ada.",
      404,
    );
  }

  if (body.data.status !== undefined) {
    // blok validasi owner-cancel dan transisi manual yang sudah ada tetap di sini
  }

  const lockError = invoiceSettingsLockedError(
    current.status,
    Object.keys(body.data),
  );
  if (lockError) return jsonError(lockError, 422);
}
```

Route item (`invoices/[id]/items`, `invoice-items/[id]`) tidak perlu diubah; trigger DB menolak dan `dbErrorResponse` memetakannya.

- [ ] **Step 6: Verifikasi**

Run: `npx vitest run lib/supabase/http.test.ts lib/admin/status-flow.test.ts`
Run: `npx tsc --noEmit`
Run: `npx eslint .`

Checklist SQL setelah migrasi (transaksi di-rollback):
- Insert/update/delete item pada invoice `draft` dan `terkirim` → berhasil.
- Insert/update/delete item pada invoice `lunas` → `INVOICE_LUNAS_TIDAK_BOLEH_DIUBAH`; pada `batal` → `INVOICE_BATAL_TIDAK_BOLEH_DIUBAH`.
- Owner menghapus invoice `lunas` → berhasil (cascade tidak terblokir).

---

### Task 3: Wajibkan isian langkah dan persetujuan di API status order (#3)

**Files:**
- Modify: `lib/supabase/schemas.ts`
- Modify: `lib/supabase/schemas.test.ts`
- Modify: `lib/admin/status-flow.ts`
- Modify: `lib/admin/status-flow.test.ts`
- Modify: `app/api/admin/orders/[id]/status/route.ts`
- Modify: `app/admin/(dashboard)/order/[id]/order-detail-manager.tsx`

**Interfaces:**
- `orderStatusSchema` menerima field opsional `approval?: boolean`.
- Produces: `orderStatusStepError(target, current, input)` dan `orderStatusNote(note, approval)` di `lib/admin/status-flow.ts`.

- [ ] **Step 1: Tulis test dulu**

Di `lib/supabase/schemas.test.ts` dalam blok `orderStatusSchema`:

```ts
it("menerima approval boolean dan menolak tipe lain", () => {
  expect(
    orderStatusSchema.safeParse({ status: "dikerjakan", approval: true }).success,
  ).toBe(true);
  expect(
    orderStatusSchema.safeParse({ status: "dikerjakan", approval: "ya" }).success,
  ).toBe(false);
});
```

Di `lib/admin/status-flow.test.ts`, impor `orderStatusNote`, `orderStatusStepError` dan tambah:

```ts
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
```

Run: `npx vitest run lib/supabase/schemas.test.ts lib/admin/status-flow.test.ts` — gagal dulu.

- [ ] **Step 2: Tambah field approval di schema**

Di `lib/supabase/schemas.ts`, `orderStatusSchema`:

```ts
approval: z.boolean().optional(),
```

- [ ] **Step 3: Tambah helper server di status-flow**

Di `lib/admin/status-flow.ts`, setelah `orderStepError`:

```ts
/** Validasi langkah status memakai data order yang tersimpan di database. */
export function orderStatusStepError(
  target: ServiceStatus,
  current: { diagnosis: string | null; totalAmount: number },
  input: { note?: string | null; approval?: boolean },
): string | null {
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
```

Jalankan test Step 1 — hijau.

- [ ] **Step 4: Validasi di route status order**

Di `app/api/admin/orders/[id]/status/route.ts`:
- Impor `orderStatusNote`, `orderStatusStepError` dari `@/lib/admin/status-flow`.
- Ubah select baris saat ini agar selalu mengambil field validasi:

```ts
const { data: current, error: currentError } = await supabase
  .from("service_orders")
  .select("status, assigned_technician_id, diagnosis, total_amount, equipment")
  .eq("id", parsedId.data)
  .maybeSingle<{
    status: string;
    assigned_technician_id: string | null;
    diagnosis: string | null;
    total_amount: number | null;
    equipment: { label: string; returned: boolean }[] | null;
  }>();
```

- Setelah cek transisi (`canTransitionOrder`) dan sebelum memanggil RPC, tambahkan:

```ts
const stepError = orderStatusStepError(
  body.data.status,
  {
    diagnosis: current.diagnosis,
    totalAmount: Number(current.total_amount ?? 0),
  },
  { note: body.data.note, approval: body.data.approval },
);
if (stepError) return jsonError(stepError, 422);
```

- Di panggilan RPC `change_order_status`, ganti `p_note`:

```ts
p_note: orderStatusNote(body.data.note, body.data.approval === true),
```

Validasi perlengkapan dan pickup invoice tetap seperti sekarang.

- [ ] **Step 5: Kirim approval dari dialog status UI**

Di `app/admin/(dashboard)/order/[id]/order-detail-manager.tsx` `handleStatus`:
- Hapus baris `if (approval) noteParts.push("Pelanggan setuju");`.
- Tambahkan `approval` ke body POST `/status`:

```ts
body: JSON.stringify({
  status: target,
  approval,
  note: note || null,
  public_note: publicNote.trim() || null,
  // ...sisanya tetap
}),
```

Pengiriman PATCH field (diagnosis, total_amount, estimated_finish_at, equipment) sebelum POST tetap seperti sekarang, sehingga server membaca nilai terbaru dari database.

- [ ] **Step 6: Verifikasi**

Run: `npx vitest run lib/supabase/schemas.test.ts lib/admin/status-flow.test.ts`
Run: `npx tsc --noEmit`
Run: `npx eslint .`

---

### Task 4: Laporan — alokasi diskon & PPh 21 proporsional (#4)

**Files:**
- Modify: `lib/admin/report.ts`
- Modify: `lib/admin/report.test.ts`
- Modify: `app/admin/(dashboard)/laporan/page.tsx`

**Interfaces:**
- `buildReportLines` mempertahankan tipe `ReportLine`; `serviceRevenue + sparepartRevenue === totalAmount` untuk invoice beritem.

- [ ] **Step 1: Tulis test dulu di report.test.ts**

Tambah kasus di `describe("buildReportLines")`:

```ts
it("mengalokasikan diskon proporsional ke jasa dan sparepart", () => {
  const [line] = buildReportLines([
    { ...baseInvoice, totalAmount: 450_000 },
  ]);
  expect(line.serviceRevenue).toBe(180_000);
  expect(line.sparepartRevenue).toBe(270_000);
  expect(line.serviceProfit).toBe(180_000);
  expect(line.sparepartProfit).toBe(70_000);
  expect(line.profit).toBe(250_000);
});

it("mengalokasikan PPh 21 proporsional ke jasa dan sparepart", () => {
  const [line] = buildReportLines([
    { ...baseInvoice, totalAmount: 438_750 },
  ]);
  expect(line.serviceRevenue).toBe(175_500);
  expect(line.sparepartRevenue).toBe(263_250);
  expect(line.serviceProfit).toBe(175_500);
  expect(line.sparepartProfit).toBe(63_250);
  expect(line.profit).toBe(238_750);
});

it("menjaga jumlah alokasi persis totalAmount saat pembulatan", () => {
  const [line] = buildReportLines([
    {
      ...baseInvoice,
      totalAmount: 100_000,
      items: [
        { quantity: 1, unitPrice: 100_000, sparepartId: null, unitCost: 0 },
        { quantity: 1, unitPrice: 200_000, sparepartId: "part-1", unitCost: 50_000 },
      ],
    },
  ]);
  expect(line.serviceRevenue).toBe(33_333);
  expect(line.sparepartRevenue).toBe(66_667);
  expect(line.serviceRevenue + line.sparepartRevenue).toBe(100_000);
});

it("jatuh kembali ke jasa bila item tidak punya harga", () => {
  const [line] = buildReportLines([
    { ...baseInvoice, totalAmount: 250_000, items: [] },
  ]);
  expect(line.serviceRevenue).toBe(250_000);
  expect(line.sparepartRevenue).toBe(0);
  expect(line.sparepartProfit).toBe(0);
});
```

Catatan: test lama `baseInvoice` (total 500.000 = subtotal) dan test CSV harus tetap lulus tanpa mengubah ekspektasi.

Run: `npx vitest run lib/admin/report.test.ts` — gagal dulu.

- [ ] **Step 2: Ubah alokasi di buildReportLines**

Di `lib/admin/report.ts`, ganti bagian penghitungan di `buildReportLines`:

```ts
let cost: number | null = 0;
let serviceGross = 0;
let sparepartGross = 0;
let sparepartCost: number | null = 0;

for (const item of invoice.items) {
  const lineRevenue = (item.unitPrice ?? 0) * item.quantity;
  if (item.sparepartId === null) {
    serviceGross += lineRevenue;
  } else {
    sparepartGross += lineRevenue;
    if (item.unitCost === null) {
      sparepartCost = null;
    } else if (sparepartCost !== null) {
      sparepartCost += item.unitCost * item.quantity;
    }
  }

  if (item.unitCost === null) {
    cost = null;
  } else if (cost !== null) {
    cost += item.unitCost * item.quantity;
  }
}

// Diskon, PPh 21, dan pembulatan dialokasikan proporsional ke kategori item
// agar Omzet Jasa + Omzet Part selalu sama dengan total invoice (netto).
const grossTotal = serviceGross + sparepartGross;
let serviceRevenue = 0;
let sparepartRevenue = 0;
if (grossTotal > 0) {
  serviceRevenue = Math.round(
    (invoice.totalAmount * serviceGross) / grossTotal,
  );
  sparepartRevenue = invoice.totalAmount - serviceRevenue;
} else if (invoice.totalAmount > 0) {
  serviceRevenue = invoice.totalAmount;
}

const serviceProfit = serviceRevenue;
const sparepartProfit =
  sparepartCost === null ? null : sparepartRevenue - sparepartCost;
```

Sisa return tetap sama (`profit: cost === null ? null : invoice.totalAmount - cost`). Perbarui komentar fungsi agar menjelaskan alokasi proporsional.

Run: `npx vitest run lib/admin/report.test.ts` — hijau.

- [ ] **Step 3: Tambah catatan di halaman laporan**

Di `app/admin/(dashboard)/laporan/page.tsx` paragraf catatan kaki (baris 267–273), tambahkan kalimat:

> Diskon dan PPh 21 dialokasikan proporsional ke omzet jasa dan sparepart, sehingga Omzet Jasa + Omzet Part sama dengan Omzet invoice.

`lib/admin/report-data.ts` tidak perlu diubah: agregat sudah menjumlahkan `line.serviceRevenue`, `line.sparepartRevenue`, dan profit.

- [ ] **Step 4: Verifikasi**

Run: `npx vitest run lib/admin/report.test.ts`
Run: `npx tsc --noEmit`
Run: `npx eslint .`

---

### Task 5: Update role + izin staf atomik dan audit hapus staf (#5)

**Files:**
- Create: `supabase/migrations/049_staff_access_rpc.sql`
- Modify: `lib/supabase/staff.ts`
- Modify: `app/api/admin/staff/[id]/route.ts`

**Interfaces:**
- DB: `public.update_staff_access(p_profile_id uuid, p_role staff_role, p_is_active boolean, p_permissions jsonb, p_updated_by uuid) returns public.profiles`.
- TS: `updateStaffAccess(admin, input)` di `lib/supabase/staff.ts`.

- [ ] **Step 1: Buat migrasi RPC**

Buat `supabase/migrations/049_staff_access_rpc.sql`:

```sql
-- 049: update profil + izin staf dalam satu transaksi.
-- p_permissions null = izin tidak disentuh; [] = hapus semua baris (owner).
begin;

create or replace function public.update_staff_access(
  p_profile_id uuid,
  p_role public.staff_role default null,
  p_is_active boolean default null,
  p_permissions jsonb default null,
  p_updated_by uuid default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
begin
  update public.profiles
  set role = coalesce(p_role, role),
      is_active = coalesce(p_is_active, is_active)
  where id = p_profile_id
  returning * into v_profile;

  if not found then
    raise exception 'STAF_TIDAK_DITEMUKAN' using errcode = 'P0002';
  end if;

  if p_permissions is not null then
    delete from public.staff_permissions where profile_id = p_profile_id;

    insert into public.staff_permissions
      (profile_id, module, can_view, can_manage, can_delete, can_view_cost, updated_by)
    select
      p_profile_id,
      x.module,
      x.can_view,
      x.can_manage,
      x.can_delete,
      coalesce(x.can_view_cost, false),
      p_updated_by
    from jsonb_to_recordset(p_permissions) as x(
      module text,
      can_view boolean,
      can_manage boolean,
      can_delete boolean,
      can_view_cost boolean
    );
  end if;

  return v_profile;
end;
$$;

revoke all on function public.update_staff_access(uuid, public.staff_role, boolean, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.update_staff_access(uuid, public.staff_role, boolean, jsonb, uuid)
  to service_role;

notify pgrst, 'reload schema';

commit;
```

Catatan: constraint `staff_permissions.module` membuat insert module tak valid gagal dan seluruh transaksi (termasuk update role) rollback. RPC hanya untuk `service_role`; route tetap `ownerOnly`.

- [ ] **Step 2: Tambah helper updateStaffAccess**

Di `lib/supabase/staff.ts`, tambahkan (dan hapus `removeStaffPermissions` yang tidak dipakai lagi setelah route diubah; `replaceStaffPermissions` tetap untuk route POST staf):

```ts
/** Update profil dan izin staf dalam satu transaksi RPC. */
export async function updateStaffAccess(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  input: {
    profileId: string;
    role: StaffRole | null;
    isActive: boolean | null;
    permissions: PermissionRow[] | null;
    updatedBy: string | null;
  },
): Promise<{
  profile: {
    id: string;
    full_name: string;
    role: string;
    is_active: boolean;
    created_at: string;
  } | null;
  error: { message: string; code?: string | null } | null;
}> {
  const { data, error } = await admin.rpc("update_staff_access", {
    p_profile_id: input.profileId,
    p_role: input.role,
    p_is_active: input.isActive,
    p_permissions: input.permissions,
    p_updated_by: input.updatedBy,
  });

  return {
    profile: (data as {
      id: string;
      full_name: string;
      role: string;
      is_active: boolean;
      created_at: string;
    } | null) ?? null,
    error,
  };
}
```

- [ ] **Step 3: Pakai RPC di route PATCH staf**

Di `app/api/admin/staff/[id]/route.ts`:
- Ganti impor `removeStaffPermissions`, `replaceStaffPermissions` dengan `updateStaffAccess`.
- Pertahankan semua validasi awal (tidak boleh turunkan/nonaktifkan diri, target ada, owner tidak boleh diubah izinnya, minimal satu owner aktif).
- Ganti blok `profilePatch`, update profil, dan cabang `becomesOwner/roleChanged/wantsPermissions` (baris 124–191) dengan:

```ts
const becomesOwner = body.data.role === "owner";
const roleChanged =
  body.data.role !== undefined && body.data.role !== target.role;

let permissionsToWrite: PermissionRow[] | null = null;
if (becomesOwner) {
  permissionsToWrite = [];
} else if (roleChanged) {
  // Ganti role = reset izin ke preset role baru.
  permissionsToWrite = permissionRowsForRole(body.data.role as StaffRole);
} else if (wantsPermissions) {
  permissionsToWrite = resolveRows(body.data);
}

const { profile, error } = await updateStaffAccess(admin, {
  profileId: targetId,
  role: body.data.role ?? null,
  isActive: body.data.is_active ?? null,
  permissions: permissionsToWrite,
  updatedBy: session.userId,
});

const mapped = dbErrorResponse(error);
if (mapped) return mapped;
if (!profile) {
  return jsonError(
    "Staf tidak ditemukan. Muat ulang daftar staf lalu pilih akun yang masih ada.",
    404,
  );
}
```

- Hapus variabel `profile: ... | null = null;` dan blok pengambilan ulang profil setelahnya; lanjut ke `logAudit("staff.update")` dan `return jsonOk(profile)`.
- Hapus `STAF_TIDAK_DITEMUKAN` mapping? Tidak perlu: `dbErrorResponse` fallback memberi pesan 500; karena route sudah mengecek target ada, kasus ini hanya race. Bila ingin pesan 404, tambahkan token di `TOKEN_RULES` (`STAF_TIDAK_DITEMUKAN`, 404, "Staf tidak ditemukan. Muat ulang daftar staf lalu pilih akun yang masih ada.") dan test di `http.test.ts`.

- [ ] **Step 4: Audit hapus staf**

Di `DELETE` route yang sama, setelah `deleteUser` sukses dan sebelum `return jsonOk(...)`:

```ts
await logAudit({
  action: "staff.delete",
  entity: "profiles",
  entityId: targetId,
  metadata: { role: target.role },
});
```

- [ ] **Step 5: Verifikasi**

Run: `npx tsc --noEmit`
Run: `npx eslint .`

Checklist SQL setelah migrasi (transaksi di-rollback):
- `update_staff_access` dengan `p_permissions` berisi module tak valid → error constraint dan perubahan `role`/`is_active` ikut batal.
- `p_permissions = null` → role/status berubah, baris izin lama utuh.
- `p_permissions = '[]'::jsonb` → role owner, semua baris izin terhapus.
- Role `authenticated` tidak bisa memanggil RPC; `service_role` bisa.

---

### Task 6: Overview jangan menelan error query (#6)

**Files:**
- Modify: `lib/admin/overview-data.ts`

**Interfaces:**
- `loadOverviewData` melempar `Error` berpesan Indonesia bila salah satu query hitungan/daftar terbaru gagal (konsisten dengan `fetchRows`).

- [ ] **Step 1: Periksa error setelah Promise.all**

Di `lib/admin/overview-data.ts`:
- Impor `dbErrorMessage` dari `@/lib/supabase/http`.
- Setelah `Promise.all` (baris 236), sebelum pemakaian data lain, tambahkan:

```ts
const failed =
  testimonialCount.error ??
  recentOrdersResult.error ??
  recentInvoicesResult.error ??
  pendingCancelResult.error;
if (failed) {
  throw new Error(
    dbErrorMessage({ message: failed.message, code: failed.code }) ??
      "Ringkasan dashboard gagal dimuat dari database. Muat ulang halaman lalu coba lagi.",
  );
}
```

Fallback `?? 0` / `?? []` yang sudah ada boleh dipertahankan untuk menangani `data` null tanpa error; yang penting error tidak lagi diabaikan.

- [ ] **Step 2: Verifikasi**

Run: `npx tsc --noEmit`
Run: `npx eslint .`
Run: `npx vitest run` (pastikan test overview/terkait tetap hijau).

---

### Task 7: Hapus lampiran — baris DB dulu, storage kemudian (#7)

**Files:**
- Modify: `app/api/admin/orders/[id]/attachments/[attachmentId]/route.ts`

**Interfaces:**
- `DELETE` mengembalikan sukses setelah metadata terhapus meski pembersihan storage gagal (objek yatim dicatat di log).

- [ ] **Step 1: Balik urutan hapus**

Di `app/api/admin/orders/[id]/attachments/[attachmentId]/route.ts`:
- Hapus impor `storageErrorResponse` yang tidak lagi dipakai.
- Setelah metadata ditemukan (`if (!data) ... 404`), ganti blok hapus storage lalu hapus baris (baris 46–67) dengan:

```ts
// Metadata dihapus dulu supaya foto langsung hilang dari UI. Berkas storage
// dibersihkan setelahnya; bila gagal, objek yatim hanya dicatat di log.
const { data: deleted, error: deleteError } = await supabase
  .from("service_attachments")
  .delete()
  .eq("id", data.id)
  .eq("order_id", parsedId.data)
  .select("id")
  .maybeSingle();

const mappedDelete = dbErrorResponse(deleteError);
if (mappedDelete) return mappedDelete;
if (!deleted) {
  return jsonError(
    "Foto tidak ditemukan. Muat ulang halaman order lalu pilih foto yang masih ada.",
    404,
  );
}

const { error: removeError } = await createSupabaseAdminClient()
  .storage.from(ATTACHMENT_BUCKET)
  .remove([data.storage_path]);

if (removeError) {
  console.error("attachment delete storage:", removeError);
}
```

`logAudit("attachment.delete")` dan `return jsonOk({ deleted: true })` tetap di akhir.

- [ ] **Step 2: Verifikasi**

Run: `npx tsc --noEmit`
Run: `npx eslint .`

---

### Task 8: Paginasi server daftar sparepart (#8)

**Files:**
- Create: `supabase/migrations/050_admin_sparepart_summary.sql`
- Modify: `app/admin/(dashboard)/sparepart/page.tsx`
- Modify: `app/admin/(dashboard)/sparepart/sparepart-manager.tsx`

**Interfaces:**
- DB: RPC `public.admin_sparepart_summary()` → jsonb `{ total, active, low_stock, total_units, stock_value }`.
- Page meneruskan `stats`, `state`, `statusFilter` ke `SparepartManager` dan merender `Pager`.

- [ ] **Step 1: Buat migrasi ringkasan sparepart**

Buat `supabase/migrations/050_admin_sparepart_summary.sql`:

```sql
-- 050: ringkasan kartu statistik Sparepart untuk seluruh data sesuai RLS.
begin;

create or replace function public.admin_sparepart_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*),
    'active', count(*) filter (where is_active),
    'low_stock', count(*) filter (where is_active and stock_quantity <= min_stock),
    'total_units', coalesce(sum(stock_quantity), 0),
    'stock_value', coalesce(sum(sell_price * stock_quantity), 0)
  )
  from public.spareparts;
$$;

revoke all on function public.admin_sparepart_summary() from public, anon;
grant execute on function public.admin_sparepart_summary() to authenticated;

notify pgrst, 'reload schema';

commit;
```

Definisi statistik sama dengan UI lama: `active` = `is_active`; `low_stock` = aktif dan `stock_quantity <= min_stock`; `total_units` dan `stock_value` menjumlahkan seluruh sparepart (aktif maupun nonaktif).

- [ ] **Step 2: Ubah halaman sparepart menjadi daftar server**

Di `app/admin/(dashboard)/sparepart/page.tsx`:
- Impor `redirect` dari `next/navigation`, `Pager`, `ilikeFilter`, `listHref`, `pageWindow`, `parseListState`, `rangeFor` dari `@/lib/admin/list-params`, dan `type ListState` bila perlu.
- Tambah tipe filter dan parser:

```ts
type SparepartStatusFilter = "all" | "active" | "inactive";

function parseStatusFilter(
  raw: string | string[] | undefined,
): SparepartStatusFilter {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "active" || value === "inactive" ? value : "all";
}
```

- Ganti signature dan isi query:

```ts
export default async function SparepartsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireStaffPage("spareparts");
  const params = await searchParams;
  const state = parseListState(params);
  const statusFilter = parseStatusFilter(params.status);
  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from("spareparts")
    .select("*", { count: "exact" });

  if (statusFilter === "active") query = query.eq("is_active", true);
  if (statusFilter === "inactive") query = query.eq("is_active", false);
  if (state.search) {
    query = query.or(
      ["sku", "name", "category"]
        .map((column) => ilikeFilter(column, state.search))
        .join(","),
    );
  }

  query = query
    .order("name", { ascending: true })
    .order("id", { ascending: true });

  const range = rangeFor(state.page, state.pageSize);

  const [
    sparepartsResult,
    movementsResult,
    ordersResult,
    categoriesResult,
    summaryResult,
  ] = await Promise.all([
    query.range(range.from, range.to),
    supabase
      .from("stock_movements")
      .select(
        "*, staff:profiles(full_name), sparepart:spareparts(name, sku), order:service_orders(ticket_number)",
      )
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("service_orders")
      .select("id, ticket_number")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("sparepart_categories")
      .select("id, name, code")
      .order("name", { ascending: true }),
    supabase.rpc("admin_sparepart_summary"),
  ]);
```

- Setelah itu:

```ts
const spareparts = (sparepartsResult.data ?? []) as Sparepart[];
const total = sparepartsResult.count ?? 0;
const win = pageWindow(state, total);
const filters = {
  status: statusFilter === "all" ? undefined : statusFilter,
};
if (win.page !== state.page) {
  redirect(listHref("/admin/sparepart", state, filters, { page: win.page }));
}
const clampedState = { ...state, page: win.page };

const summary = (summaryResult.data ?? {}) as Partial<
  Record<"total" | "active" | "low_stock" | "total_units" | "stock_value", number>
>;
const stats = {
  active: Number(summary.active ?? 0),
  lowStock: Number(summary.low_stock ?? 0),
  totalUnits: Number(summary.total_units ?? 0),
  stockValue: Number(summary.stock_value ?? 0),
};
```

- `getSparepartCostMap` tetap hanya untuk `spareparts` halaman aktif (owner saja).
- Kirim props: `stats`, `state={clampedState}`, `statusFilter`, dan props lama (`spareparts`, `movements`, `orders`, `categories`, `canManage`, `canDelete`, `canSeeCost`).
- Render `<Pager path="/admin/sparepart" state={clampedState} total={total} filters={filters} />` setelah `SparepartManager` di dalam fragment yang sama.

- [ ] **Step 3: Sesuaikan SparepartManager**

Di `app/admin/(dashboard)/sparepart/sparepart-manager.tsx`:
- Impor `ListSearch`, `ListSelect` dari `@/components/admin/list-controls` dan `type ListState` dari `@/lib/admin/list-params`.
- Ganti props: tambah

```ts
stats: {
  active: number;
  lowStock: number;
  totalUnits: number;
  stockValue: number;
};
state: ListState;
statusFilter: "all" | "active" | "inactive";
```

- Hapus state lokal `search` dan `activeFilter`, tipe `ActiveFilter` yang tak terpakai, serta `filtered` useMemo (baris 110–122).
- Susun filter dan opsi status di komponen:

```ts
const filters = {
  status: statusFilter === "all" ? undefined : statusFilter,
};
const STATUS_OPTIONS = [
  { value: "all", label: "Semua status" },
  { value: "active", label: "Aktif" },
  { value: "inactive", label: "Nonaktif" },
];
```

- `StatStrip` memakai `stats`: "Sparepart aktif" → `stats.active`; "Stok menipis" → `stats.lowStock` (tone danger); "Total unit" → `stats.totalUnits`; "Nilai jual stok" → `formatRupiah(stats.stockValue)` (tone accent).
- Ganti input cari + select status (baris 364–384) dengan:

```tsx
<div className="flex flex-col gap-3 sm:flex-row sm:items-center">
  <ListSearch
    path="/admin/sparepart"
    state={state}
    filters={filters}
    placeholder="Cari SKU, nama, atau kategori…"
  />
  <ListSelect
    path="/admin/sparepart"
    state={state}
    filters={filters}
    name="status"
    label="Status sparepart"
    value={statusFilter}
    options={STATUS_OPTIONS}
  />
</div>
```

- Tabel memetakan `spareparts` langsung (bukan `filtered`).
- `EmptyState` (baris 680–684) membedakan data kosong vs hasil filter kosong:

```tsx
{spareparts.length === 0 ? (
  state.search || statusFilter !== "all" ? (
    <EmptyState
      title="Tidak ada sparepart yang cocok"
      description="Ubah kata kunci pencarian atau filter status lalu coba lagi."
    />
  ) : (
    <EmptyState
      title="Belum ada sparepart"
      description="Tambahkan sparepart agar bisa dipakai pada item invoice dan buku stok."
    />
  )
) : ( /* tabel yang sudah ada */ )}
```

- Dropdown filter buku stok (baris 790–801) mengambil opsi unik dari `movements` yang sudah dimuat, bukan dari `spareparts` halaman:

```ts
const movementSpareparts = useMemo(() => {
  const map = new Map<string, string>();
  for (const movement of movements) {
    if (movement.sparepart && !map.has(movement.sparepart_id)) {
      map.set(movement.sparepart_id, movement.sparepart.name);
    }
  }
  return [...map.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "id"));
}, [movements]);
```

Render opsi dari `movementSpareparts` (`key={item.id} value={item.id} {item.name}`).

- Aksi baris (catat stok, ubah, hapus) dan `stockTarget` tetap memakai `spareparts` halaman aktif; setelah `router.refresh()` halaman memuat ulang data server.

- [ ] **Step 4: Verifikasi**

Run: `npx vitest run`
Run: `npx tsc --noEmit`
Run: `npx eslint .`
Run: `npm run build`

Cek manual halaman `/admin/sparepart`:
- Data > 25 baris menampilkan pager, halaman 2, dan pilih `tampil=50`.
- Cari SKU/nama/kategori dan filter status mengubah URL (`cari`, `status`, `hal`, `tampil`) dan hasil.
- Kartu statistik tetap sama saat filter/pencarian aktif (dihitung dari seluruh data).
- Dropdown filter buku stok tetap memuat sparepart yang muncul di 200 pergerakan terakhir meski tidak ada di halaman tabel aktif.

---

## Verifikasi akhir & rollout

- Run: `npm test`
- Run: `npx tsc --noEmit`
- Run: `npx eslint .`
- Run: `npm run build`
- Terapkan migrasi `047`, `048`, `049`, `050` berurutan lebih dulu, baru deploy kode.
- Jalankan checklist SQL tiap task dalam transaksi yang di-rollback di Supabase SQL Editor.
- Setelah semuanya hijau, minta review diff; jangan commit/push sebelum diminta.
