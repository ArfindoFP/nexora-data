# Chart Ringkasan Admin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menambah chart periode fleksibel ke halaman Ringkasan admin: funnel tahap servis, aging piutang, pemakaian sparepart, konversi booking, SLA, turnaround, komposisi perangkat, dan metode bayar, semua dari data nyata.

**Architecture:** Server component `app/admin/(dashboard)/page.tsx` membaca `searchParams`, `lib/admin/overview-data.ts` mengambil data Supabase, `lib/admin/overview.ts` menghitung agregat murni, `components/admin/overview-view.tsx` merender. Chart tetap SVG tangan di `components/admin/charts.tsx`, tanpa dependensi baru.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind v4, Supabase (`@supabase/ssr`), Vitest, zod.

**Spec:** `DESIGN.md` (identitas visual admin dark metallic) dan keputusan desain yang disetujui di sesi 2026-12-09. Bagian "Katalog chart" di dokumen ini adalah sumber kebenaran copy panel.

## Global Constraints

- Bahasa UI dan komentar kode: Bahasa Indonesia. Tanpa em dash di copy.
- Tanpa dependensi baru, tanpa library chart, tanpa Route Handler baru, tanpa ubah skema atau migrasi.
- Token warna admin dari `.nx-block` (`--bjork-*`, `--blk-*`). Jangan pakai warna ad hoc atau token situs publik.
- Angka hanya dari data nyata. Tidak ada delta, testimoni, atau metrik karangan.
- Semua agregasi tanggal memakai zona `Asia/Jakarta`, bukan waktu server.
- Query baris mentah wajib dipaginasi: batas PostgREST 1000 baris per request.
- Periode global: `?periode=7|30|90|180|365|1095` atau `?dari=YYYY-MM-DD&sampai=YYYY-MM-DD`. Nilai tidak valid jatuh ke 30 hari. Span maksimum 1095 hari.
- "Hari ini" tidak disediakan sebagai opsi periode.
- Chart snapshot (status, beban teknisi, aging piutang) tidak mengikuti periode global.
- Funnel tahap servis memakai jendela tetap 90 hari dan menulis jendelanya di judul.
- Patuhi `prefers-reduced-motion`; motion hanya hover dan transisi 150-320ms.

## Katalog Chart

Setiap panel wajib punya `description` yang menyebut pertanyaan dan rentangnya, plus empty state spesifik. Teks di tabel ini dipakai apa adanya.

### Section Tren (ikut periode global)

| Panel | Data yang dilihat | Cara pakai | Empty state |
|---|---|---|---|
| Order aktif (sparkline kartu metrik) | jumlah order per bucket dari `service_orders.created_at`, status aktif masuk s/d menunggu sparepart | lihat arah naik/turun, siapkan kapasitas meja dan teknisi | Belum ada order pada periode ini. |
| Pendapatan (sparkline kartu metrik) | total `payments.amount` per bucket menurut `paid_at` | lihat ritme kas masuk, cocokkan dengan invoice terkirim | Belum ada pembayaran pada periode ini. |
| Order masuk | order baru per hari/minggu/bulan dari `created_at` | cari lonjakan atau hari kosong, atur jadwal penerimaan | Belum ada order dalam rentang ini. |
| Pendapatan harian | rupiah dari `payments.amount` per bucket, `paid_at` | bandingkan hari ramai vs sepi, dasar rekonsiliasi kas | Belum ada pembayaran dalam rentang ini. |
| Booking vs order | dua garis: `service_bookings.created_at` vs `service_orders.created_at` per bucket | booking naik tapi order datar berarti intake bocor | Belum ada booking atau order dalam rentang ini. |
| Lama servis | rata-rata hari `created_at` ke `completed_at`, hanya order selesai atau diambil, per bucket | angka naik berarti operasi melambat, cek funnel. Sembunyi jika rentang di bawah 30 hari | Belum ada order selesai di rentang ini. |
| SLA telat per minggu | persen order selesai yang `completed_at` lewat `estimated_finish_at`, per minggu | minggu tinggi berarti janji estimasi meleset. Sembunyi jika rentang di bawah 30 hari | Belum ada order selesai dengan estimasi di rentang ini. |
| Komposisi perangkat | jumlah order per `devices.device_type` dalam rentang | putuskan stok part dan pembagian keahlian | Belum ada perangkat tercatat di rentang ini. |
| Metode bayar | total rupiah per `payments.method` | siapkan kembalian dan QRIS, cek metode yang jarang dipakai | Belum ada pembayaran di rentang ini. |
| Pemakaian sparepart | total qty `stock_movements` tipe `keluar` per part, top 5 | daftar restock prioritas dari pemakaian nyata | Belum ada pemakaian sparepart di rentang ini. |
| Konversi booking per metode | booking dengan `order_id` terisi dibagi total per `method`, tampil `x/y` | channel mana yang benar-benar menghasilkan order | Belum ada booking di rentang ini. |

### Section Kondisi sekarang (snapshot)

| Panel | Data yang dilihat | Cara pakai | Empty state |
|---|---|---|---|
| Sebaran status order (sudah ada) | order aktif sekarang per status | lihat yang tertahan di persetujuan atau menunggu part | Tidak ada order aktif. |
| Status booking | jumlah booking sekarang per status | antrean booking yang belum dikonfirmasi | Belum ada booking. |
| Beban teknisi | jumlah order aktif per `assigned_technician_id`, urut desc, nama dari `profiles` | pindahkan order ke teknisi kosong | Belum ada order aktif yang ditugaskan. |
| Funnel tahap servis (90 hari terakhir) | median jam per tahap dari `service_status_history` | temukan tahap paling lama dan perbaiki di situ. Tampil `sampel n`, sembunyi jika sampel di bawah 5 | Sampel transisi belum cukup (butuh minimal 5 order). |

### Section Uang dan stok

| Panel | Data yang dilihat | Cara pakai | Empty state |
|---|---|---|---|
| Aging piutang | invoice belum lunas, umur dari `issued_at`: 0-7, 8-14, 15-30, di atas 30 hari, nilai rupiah dan jumlah | daftar penagihan, mulai dari bucket tertua. Klik menuju invoice terfilter | Tidak ada piutang berjalan. |

### Section Daftar terbaru (tidak berubah)

Order terbaru, invoice terbaru, stok menipis.

## Struktur File

| File | Tanggung jawab |
|---|---|
| `lib/admin/period.ts` (baru) | parse dan validasi periode, cap, pilih bucket, label dan key Jakarta |
| `lib/admin/period.test.ts` (baru) | test util periode |
| `lib/admin/overview.ts` (baru) | agregasi murni: bucket, turnaround, SLA, funnel, aging, konversi, top part, beban teknisi |
| `lib/admin/overview.test.ts` (baru) | test agregasi |
| `lib/admin/fetch-all.ts` (baru) | paginasi query Supabase, cap baris |
| `lib/admin/fetch-all.test.ts` (baru) | test paginasi |
| `lib/admin/overview-data.ts` (baru) | query Supabase, rakit `OverviewData` |
| `components/admin/charts.tsx` (ubah) | `RankBars` baru, `AreaTrend` dukung series kedua dan label sumbu, `BarSeries` label puncak |
| `components/admin/overview-view.tsx` (ubah) | bar periode, section, panel baru, empty state |
| `app/admin/(dashboard)/page.tsx` (ubah) | baca `searchParams`, panggil data layer, hapus agregasi inline |

## Review Focus

1. Rentang 1095 hari melewati 1000 baris PostgREST: chart bisa salah tanpa error. Paginasi wajib, test memakai 1500 baris palsu.
2. Order pukul 23:30 WIB tidak boleh jatuh ke hari berikutnya.
3. Invoice lunas sebagian, batal, dan draft tidak boleh masuk bucket piutang.
4. Booking `dibatalkan` yang punya `order_id` tidak dihitung jadi order.
5. RLS teknisi: chart hanya berisi order sendiri, nama teknisi lain tidak muncul.

## Audit Status 2026-12-09

Checklist di bawah ditandai hanya jika ada bukti dari diff, tes, atau command yang tercatat. Tes gagal awal, pengujian visual, akun teknisi, dan commit tidak diasumsikan.

Temuan sebelum pekerjaan dinyatakan selesai:

- `lib/admin/period.ts`: tanggal custom hanya divalidasi dengan regex; tanggal kalender mustahil seperti `2026-02-31` dapat dinormalisasi dan diterima. Bucket bulanan memakai `period.end` (`now`) bukan `endKey`, sehingga rentang historis dapat menampilkan bulan di luar pilihan.
- `lib/admin/overview-data.ts`: sparkline kartu Order aktif memakai semua order yang dibuat pada rentang, termasuk selesai/batal, bukan hanya status aktif seperti kontrak chart. `aging` menuju daftar invoice umum, bukan invoice terfilter.
- `lib/admin/overview.ts`: funnel menghitung durasi tahap dari order dibuat/status sebelumnya, bukan jelas waktu antartransisi seperti definisi katalog; perlu konfirmasi dan uji. `conversionByMethod` sudah mengembalikan hint `x/y`, tetapi verifikasi perilaku keduanya via UI belum dilakukan.
- `components/admin/charts.tsx`: kontrak `RankBars` dalam rencana mencakup `emptyLabel` dan item `href`, tetapi implementasi tidak menyediakan keduanya. `AreaTrend` tidak menunjukkan garis maksimum yang disebut kontrak. Belum diuji manual pada 375px/1440px.
- RLS teknisi belum dicek dengan sesi akun nyata. Kebijakan SQL menunjukkan pembatasan order/history dan profil, tetapi ini bukan pengganti uji runtime.
- Deskripsi grafik dan periode aging belum semuanya mengikuti katalog; `ChartEmpty` ada untuk data chart, namun belum teruji di browser.

---

### Task 1: Util periode

**Files:**
- Create: `lib/admin/period.ts`
- Test: `lib/admin/period.test.ts`

**Interfaces:**
- Produces:
  - `type Bucket = "hari" | "minggu" | "bulan"`
  - `type Period = { start: Date; end: Date; days: number; bucket: Bucket; label: string }`
  - `type PeriodParams = { periode?: string; dari?: string; sampai?: string }`
  - `resolvePeriod(params: PeriodParams, now: Date): Period`
  - `bucketKeys(period: Period): string[]`
  - `bucketKey(iso: string, period: Period): string`
  - `bucketLabel(key: string, bucket: Bucket): string`
- Consumes: none.

- [ ] **Step 1: Tulis test gagal**

```ts
import { resolvePeriod, bucketKeys, bucketKey, bucketLabel } from "./period";

const now = new Date("2026-12-09T03:00:00Z");

test("default 30 hari, bucket harian", () => {
  const p = resolvePeriod({}, now);
  expect(p.days).toBe(30);
  expect(p.bucket).toBe("hari");
  expect(bucketKeys(p)).toHaveLength(30);
});

test("periode tidak dikenal jatuh ke 30", () => {
  expect(resolvePeriod({ periode: "abc" }, now).days).toBe(30);
  expect(resolvePeriod({ periode: "1095" }, now).days).toBe(1095);
  expect(resolvePeriod({ periode: "1095" }, now).bucket).toBe("bulan");
  expect(resolvePeriod({ periode: "365" }, now).bucket).toBe("minggu");
});

test("custom tidak valid jatuh ke 30", () => {
  expect(resolvePeriod({ dari: "2026-03-01", sampai: "2026-01-01" }, now).days).toBe(30);
  expect(resolvePeriod({ dari: "2022-01-01", sampai: "2026-12-01" }, now).days).toBe(30);
  expect(resolvePeriod({ dari: "2026-01-01" }, now).days).toBe(30);
});

test("tanggal 23:30 WIB tetap hari yang sama", () => {
  const p = resolvePeriod({ periode: "7" }, now);
  expect(bucketKey("2026-12-08T16:30:00Z", p)).toBe("2026-12-08");
});

test("label harian dan bulanan", () => {
  expect(bucketLabel("2026-12-09", "hari")).toBe("9 Des");
  expect(bucketLabel("2026-12", "bulan")).toBe("Des 2026");
});
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `npx vitest run lib/admin/period.test.ts`
Expected: FAIL, module `./period` belum ada. Tidak ada bukti run RED awal.

- [x] **Step 3: Implement `lib/admin/period.ts`**

Aturan: allowlist `[7, 30, 90, 180, 365, 1095]`. Custom sah hanya bila `dari <= sampai` dan span 1 sampai 1095 hari. Bucket: `days <= 31` harian, `days <= 180` mingguan, sisanya bulanan. Key Jakarta memakai `Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", ... })`, sama seperti `jakartaKey` di `page.tsx` lama. Key minggu = nomor pekan dihitung dari `start` (7 hari per bucket, bukan ISO week), format `W1`, `W2`, dan seterusnya. Key bulan `YYYY-MM`.

- [x] **Step 4: Jalankan, pastikan lulus**

Run: `npx vitest run lib/admin/period.test.ts`
Expected: PASS, semua test hijau. Lulus pada verifikasi sebelumnya.

- [ ] **Step 5: Commit**

```bash
git add lib/admin/period.ts lib/admin/period.test.ts
git commit -m "feat: tambah util periode dashboard admin"
```

---

### Task 2: Agregasi murni

**Files:**
- Create: `lib/admin/overview.ts`
- Test: `lib/admin/overview.test.ts`

**Interfaces:**
- Consumes: `Period`, `bucketKey`, `bucketLabel`, `bucketKeys` dari Task 1.
- Produces:
  - `countByBucket(dates: string[], period: Period): Point[]` (hanya bucket yang punya data; urut sesuai `bucketKeys`)
  - `turnaroundDays(orders: Array<{ created_at: string; completed_at: string | null }>, period: Period): Point[]`
  - `latePercent(orders: Array<{ completed_at: string | null; estimated_finish_at: string | null }>, period: Period): Point[]`
  - `funnelStages(history: Array<{ order_id: string; to_status: string; created_at: string }>, orderCreated: Map<string, string>, minSample = 5): Array<{ label: string; value: number; hint: string }>`
  - `agingBuckets(invoices: Array<{ issued_at: string; total_amount: number; paid_amount: number }>, now: Date): Array<{ label: string; value: number; hint: string }>`
  - `topStockUsage(rows: Array<{ quantity: number; sparepart: { name: string; sku: string } | null }>, limit = 5): Array<{ label: string; value: number; hint: string }>`
  - `conversionByMethod(bookings: Array<{ method: string; order_id: string | null; status: string }>): Array<{ label: string; value: number; hint: string }>`
  - `technicianLoad(orders: Array<{ assigned_technician_id: string | null }>, names: Map<string, string>): Array<{ label: string; value: number }>`

- [ ] **Step 1: Tulis test gagal**

```ts
import {
  countByBucket, turnaroundDays, latePercent, funnelStages,
  agingBuckets, conversionByMethod, topStockUsage, technicianLoad,
} from "./overview";
import { resolvePeriod } from "./period";

const now = new Date("2026-12-09T03:00:00Z");
const p7 = resolvePeriod({ periode: "7" }, now);

test("countByBucket menghitung per hari Jakarta", () => {
  const points = countByBucket(
    ["2026-12-08T16:30:00Z", "2026-12-08T17:30:00Z", "2026-12-07T02:00:00Z"],
    p7,
  );
  expect(points.find((x) => x.label === "9 Des")?.value).toBe(2);
  expect(points.find((x) => x.label === "8 Des")?.value).toBe(1);
});

test("turnaround rata-rata hari", () => {
  const points = turnaroundDays([
    { created_at: "2026-12-01T02:00:00Z", completed_at: "2026-12-03T02:00:00Z" },
    { created_at: "2026-12-01T02:00:00Z", completed_at: "2026-12-05T02:00:00Z" },
    { created_at: "2026-12-01T02:00:00Z", completed_at: null },
  ], p7);
  expect(points.reduce((s, x) => s + x.value, 0)).toBeCloseTo(3, 5);
});

test("SLA telat", () => {
  const points = latePercent([
    { completed_at: "2026-12-08T05:00:00Z", estimated_finish_at: "2026-12-08T02:00:00Z" },
    { completed_at: "2026-12-08T01:00:00Z", estimated_finish_at: "2026-12-08T02:00:00Z" },
  ], p7);
  expect(points[0].value).toBe(50);
});

test("funnel median dan sampel minimum", () => {
  const created = new Map([["a", "2026-12-01T00:00:00Z"], ["b", "2026-12-01T00:00:00Z"], ["c", "2026-12-01T00:00:00Z"]]);
  const history = ["a", "b", "c"].map((id) => ({
    order_id: id, to_status: "diagnosa", created_at: "2026-12-01T02:00:00Z",
  }));
  expect(funnelStages(history, created)).toEqual([]);
  expect(funnelStages(history, created, 3)[0].value).toBe(2);
});

test("aging piutang melewati 30 hari", () => {
  const buckets = agingBuckets([
    { issued_at: "2026-10-20T00:00:00Z", total_amount: 500000, paid_amount: 0 },
  ], now);
  expect(buckets.find((b) => b.label === "Di atas 30 hari")?.value).toBe(500000);
});

test("konversi booking per metode", () => {
  const rows = conversionByMethod([
    { method: "datang", order_id: "x", status: "baru" },
    { method: "datang", order_id: "y", status: "dikonfirmasi" },
    { method: "datang", order_id: "z", status: "dijadwalkan" },
    { method: "datang", order_id: null, status: "baru" },
    { method: "panggil", order_id: null, status: "baru" },
  ]);
  expect(rows[0]).toMatchObject({ label: "Datang", value: 75, hint: "3/4 jadi order" });
  expect(rows[1].value).toBe(0);
});

test("booking dibatalkan tidak dihitung konversi", () => {
  const rows = conversionByMethod([
    { method: "datang", order_id: "x", status: "dibatalkan" },
    { method: "datang", order_id: "y", status: "baru" },
  ]);
  expect(rows[0]).toMatchObject({ value: 100, hint: "1/1 jadi order" });
});

test("topStockUsage urut desc dan potong", () => {
  const rows = Array.from({ length: 7 }, (_, i) => ({
    quantity: i + 1, sparepart: { name: `Part ${i}`, sku: `S${i}` },
  }));
  expect(topStockUsage(rows)).toHaveLength(5);
  expect(topStockUsage(rows)[0].label).toBe("Part 6");
});

test("technicianLoad mengabaikan null", () => {
  const rows = technicianLoad(
    [{ assigned_technician_id: "u1" }, { assigned_technician_id: null }],
    new Map([["u1", "Budi"]]),
  );
  expect(rows).toEqual([{ label: "Budi", value: 1 }]);
});
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `npx vitest run lib/admin/overview.test.ts`
Expected: FAIL, module `./overview` belum ada. Tidak ada bukti run RED awal.

- [x] **Step 3: Implement `lib/admin/overview.ts`**

Aturan: funnel memakai median jam per tahap (diagnosa, menunggu persetujuan, dikerjakan, menunggu sparepart, selesai, diambil), urut `ORDER_FLOW` dari `lib/admin/status-flow.ts`. Tahap tanpa sampel tidak ditampilkan. Aging memakai umur hari `issued_at` dan hanya invoice yang `paid_amount < total_amount`. Konversi membuang booking berstatus `dibatalkan` sebelum menghitung, lalu memakai label metode Bahasa Indonesia. `Point` diambil dari `@/components/admin/charts`.

- [x] **Step 4: Jalankan, pastikan lulus**

Run: `npx vitest run lib/admin/overview.test.ts`
Expected: PASS. Lulus pada verifikasi sebelumnya.

- [ ] **Step 5: Commit**

```bash
git add lib/admin/overview.ts lib/admin/overview.test.ts
git commit -m "feat: tambah agregasi chart ringkasan"
```

---

### Task 3: Data layer Supabase

**Files:**
- Create: `lib/admin/fetch-all.ts`
- Create: `lib/admin/fetch-all.test.ts`
- Create: `lib/admin/overview-data.ts`
- Modify: `app/admin/(dashboard)/page.tsx:1-234` (pindahkan tipe dan query)

**Interfaces:**
- Consumes: `resolvePeriod`, `countByBucket`, `turnaroundDays`, `latePercent`, `funnelStages`, `agingBuckets`, `topStockUsage`, `conversionByMethod`, `technicianLoad`.
- Produces:
  - `fetchAll<T>(query: { range(from: number, to: number): PromiseLike<{ data: T[] | null; error: { message: string } | null }> }, pageSize = 1000, cap = 50000): Promise<T[]>`
  - `OverviewData` (tipe diekspor dari `components/admin/overview-view.tsx`, diperluas di task ini dengan field baru: `bookingsTrend`, `turnaround`, `latePercent`, `deviceMix`, `paymentMix`, `bookingStatus`, `technicianLoad`, `funnel`, `aging`, `stockUsage`, `conversion`)
  - `loadOverviewData(supabase, args: { session: { fullName: string }; period: Period; now: Date }): Promise<OverviewData>`

- [ ] **Step 1: Tulis test `fetchAll` yang gagal**

```ts
import { fetchAll } from "./fetch-all";

function fakeQuery(total: number) {
  return {
    async range(from: number, to: number) {
      const length = Math.max(0, Math.min(total, to + 1) - from);
      return { data: Array.from({ length }, (_, i) => from + i), error: null };
    },
  };
}

test("fetchAll mengambil semua baris melewati batas 1000", async () => {
  await expect(fetchAll(fakeQuery(1500))).resolves.toHaveLength(1500);
});

test("fetchAll berhenti di cap", async () => {
  await expect(fetchAll(fakeQuery(60000), 1000, 50000)).resolves.toHaveLength(50000);
});
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `npx vitest run lib/admin/fetch-all.test.ts`
Expected: FAIL, module `./fetch-all` belum ada. Tidak ada bukti run RED awal.

- [x] **Step 3: Implement `lib/admin/fetch-all.ts` dan `lib/admin/overview-data.ts`**

`fetchAll` memanggil `.range(from, to)` berulang sampai balikan kurang dari `pageSize` atau cap tercapai, dan melempar `Error` bila `error` terisi.

Query yang diambil (paralel): order dalam rentang (`status, created_at, completed_at, estimated_finish_at, device:devices(device_type)`), payments (`amount, method, paid_at`), bookings dalam rentang (`created_at, method, order_id, status`), booking snapshot (`status`), status history 90 hari (`order_id, to_status, created_at, order:service_orders(created_at)`), stock movements keluar (`quantity, created_at, sparepart:spareparts(name, sku)`), order aktif snapshot (`status, assigned_technician_id`) untuk donut status dan beban teknisi, profiles (`id, full_name`), invoice belum lunas (`issued_at, total_amount, paid_amount`), plus query snapshot yang sudah ada di `page.tsx` (count aktif, count menunggu persetujuan, count dikerjakan, RPC `invoice_outstanding`, count testimoni, order terbaru, invoice terbaru, sparepart aktif, pengajuan batal).

Donut status order dan beban teknisi memakai snapshot order aktif, bukan hasil filter rentang, supaya angkanya cocok dengan kartu metrik.

Tandai `shortcut: cap 50k baris, pindah ke RPC agregasi bila bisnis melewati itu` di `fetchAll`.

- [x] **Step 4: Jalankan, pastikan lulus**

Run: `npx vitest run lib/admin/fetch-all.test.ts`
Expected: PASS. Test terkait lulus di verifikasi sebelumnya.
Run: `npx tsc --noEmit`
Expected: tanpa error. Lulus di verifikasi sebelumnya.

- [ ] **Step 5: Commit**

```bash
git add lib/admin/fetch-all.ts lib/admin/fetch-all.test.ts lib/admin/overview-data.ts
git commit -m "feat: tambah data layer chart ringkasan"
```

---

### Task 4: Komponen chart

**Files:**
- Modify: `components/admin/charts.tsx`

**Interfaces:**
- Produces:
  - `RankBars({ items: Array<{ label: string; value: number; hint?: string; href?: string }>; formatValue?: (value: number) => string; tone?: string; emptyLabel?: string }): JSX.Element`
  - `AreaTrend` menerima `secondary?: Point[]` dan `xTicks?: number`.

- [ ] **Step 1: Tambah `RankBars`**

Bar horizontal, `<a>`/`Link` bila `href`, label dan nilai terbaca pembaca layar, `aria-label` berisi pertanyaan chart, bar selebar rasio nilai terhadap nilai maksimum. Tanpa animasi selain hover opacity.

Catatan audit: implementasi `RankBars` yang ada belum mencakup props `emptyLabel` dan `href` pada tipe item seperti kontrak rencana.

- [ ] **Step 2: Perluas `AreaTrend` dan `BarSeries`**

`AreaTrend`: series kedua putus-putus (`strokeDasharray="6 5"`), label awal/tengah/akhir di sumbu x, garis maksimum. `BarSeries`: label nilai puncak di atas bar tertinggi. Jangan ubah kontrak props lama yang sudah dipakai.

Catatan audit: dua series, label sumbu, dan puncak ada di kode. Belum diverifikasi penuh karena series kedua memakai x-label `points` saja, dan “garis maksimum” pada kontrak belum tampak diterapkan.

- [ ] **Step 3: Verifikasi**

Run: `npx tsc --noEmit` dan `npx eslint components/admin/charts.tsx`
Expected: bersih. Cek manual breakpoint 375px dan 1440px, tidak ada overflow horizontal, focus terlihat pada `RankBars` ber-`href`.

Catatan audit: `RankBars` tidak menerima `emptyLabel` maupun `href` pada `items`, dan `ul` tidak menetapkan `role="img"`; kontrak rencana belum terpenuhi penuh. Perlu validasi ulang, khususnya chart konversi (menampilkan persentase tanpa rasio x/y) dan funnel yang menghitung durasi dari order dibuat/status sebelumnya, bukan durasi antartransisi yang didefinisikan.

- [ ] **Step 4: Commit**

```bash
git add components/admin/charts.tsx
git commit -m "feat: tambah rank bars dan label sumbu chart"
```

---

### Task 5: Tampilan Ringkasan

**Files:**
- Modify: `components/admin/overview-view.tsx`

**Interfaces:**
- Consumes: `RankBars`, `AreaTrend`, `BarSeries`, `Donut`, `Sparkline`, `StatDelta`, `ChartEmpty` dari Task 4; `OverviewData` yang diperluas di Task 3; `Period` dari Task 1.
- Produces: `PeriodBar({ period }: { period: Period })`.

- [x] **Step 1: Tambah `PeriodBar`**

Tautan `?periode=7|30|90|180|365|1095` dengan `aria-current` pada pilihan aktif, plus `<form method="get">` berisi input `dari` dan `sampai` serta tombol "Terapkan". Tanpa JavaScript klien.

Catatan audit: input tanggal diisi tanggal awal/akhir periode aktif. Perilaku submit saat pengguna mengubah hanya satu tanggal belum diuji manual.

- [ ] **Step 2: Susun section**

Section `Tren` terbuka. Section `Kondisi sekarang` dan `Uang dan stok` dibungkus `<details>` dengan `summary`. Section `Daftar terbaru` tetap terbuka. Setiap panel memakai `description` dari Katalog Chart dan empty state spesifik. Panel funnel dan aging menulis jendela waktunya di judul.

Catatan audit: struktur section dan empty state ada. Aging belum mencantumkan batas umur di judul/description; action mengarah ke daftar invoice tanpa filter bucket. Beberapa description tidak mengikuti teks katalog persis.

- [ ] **Step 3: Verifikasi**

Run: `npx tsc --noEmit` dan `npx eslint components/admin/overview-view.tsx`
Expected: bersih. Cek manual: semua panel punya empty state, tidak ada em dash di copy, tombol fokus terlihat.

- [ ] **Step 4: Commit**

```bash
git add components/admin/overview-view.tsx
git commit -m "feat: susun ulang ringkasan admin dengan chart periode"
```

---

### Task 6: Sambungkan halaman

**Files:**
- Modify: `app/admin/(dashboard)/page.tsx`

**Interfaces:**
- Consumes: `resolvePeriod` (Task 1), `loadOverviewData` (Task 3), `OverviewView` (Task 5).
- Produces: halaman Ringkasan yang membaca `searchParams` bertipe `Promise<{ periode?: string; dari?: string; sampai?: string }>`.

- [x] **Step 1: Ganti isi halaman**

Hapus agregasi inline yang sudah pindah ke lib. Pertahankan `requireStaffPage("dashboard")`, cek `can()`, dan `export const instant = false`.

- [x] **Step 2: Verifikasi tipe dan lint**

Run: `npx tsc --noEmit` dan `npx eslint app/admin/(dashboard)/page.tsx`
Expected: bersih. `npx tsc --noEmit` dan `npx eslint .` lulus; lint mencakup halaman ini.

- [ ] **Step 3: Commit**

```bash
git add "app/admin/(dashboard)/page.tsx"
git commit -m "feat: hubungkan ringkasan admin ke periode dan data layer"
```

---

### Task 7: Verifikasi menyeluruh

- [x] **Step 1: Test dan typecheck**

Run: `npx vitest run lib/admin/period.test.ts lib/admin/overview.test.ts`
Expected: PASS. Run terbaru ditambah `lib/admin/fetch-all.test.ts`, 20/20 lulus.
Run: `npm test`
Expected: semua test lama dan baru PASS. Lulus, 30 test files dan 221 test.
Run: `npx tsc --noEmit`
Expected: tanpa error. Lulus.
Run: `npx eslint .`
Expected: bersih. Lulus.
Run: `npm run build`
Expected: build sukses. Lulus.

- [ ] **Step 2: Cek manual**

`?periode=7`, `?periode=1095`, `?dari=2026-01-01&sampai=2026-03-01`, dan `?dari=2026-03-01&sampai=2026-01-01` (harus jatuh ke 30 hari). Pastikan chart kosong menampilkan empty state spesifik, tidak ada overflow horizontal di 375px, dan `prefers-reduced-motion` tidak mematikan informasi.

- [ ] **Step 3: Cek RLS teknisi secara manual**

Login sebagai teknisi, buka Ringkasan. Pastikan beban teknisi hanya berisi namanya sendiri (atau kosong bila belum ditugaskan) dan tidak ada nama teknisi lain. Login sebagai owner atau admin untuk memastikan chart terisi penuh.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "test: verifikasi chart ringkasan admin"
```
