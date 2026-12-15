# Arsitektur Nexora Data

## Ringkasan

Situs publik dan dashboard operasional layanan servis HP, laptop, PC, dan printer di Pulo Gebang, Cakung, Jakarta Timur.

- **Aplikasi:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4 melalui Turbopack.
- **Data dan autentikasi:** Supabase PostgreSQL, Auth, Realtime, dan Storage.
- **Validasi:** Zod di batas API.
- **Pola halaman:** Server Component untuk halaman dan pengambilan data awal; Client Component untuk interaksi dashboard dan formulir.

## Struktur kode

```text
app/
  page.tsx, layanan/, tarif/, faq/, tentang/, kontak/    halaman publik
  booking/                                                formulir booking publik
  cek-status/                                             pelacakan order publik
  selamat-datang/                                         welcome gate kunjungan pertama
  admin/
    login/, set-password/                                 autentikasi staf
    (dashboard)/                                          ringkasan dan modul operasional
    nota/[id]/, nota-pembayaran/[id]/                     tampilan cetak
  api/
    admin/                                                API admin per domain
    public/                                               booking, status, testimoni, garansi
  globals.css                                             token publik dan token admin terscope
  layout.tsx                                              font, metadata, JSON-LD, SiteChrome
proxy.ts                                                   welcome gate dan guard halaman admin

components/
  admin/                                                  shell, form, tabel, dialog, chart, toast
  home/, layanan/, tarif/, motion/, welcome/             komponen situs publik
  ui/                                                     primitive dan komponen antarmuka bersama
  *.tsx                                                   form dan komponen publik tingkat aplikasi

lib/
  admin/                                                  RBAC, alur status, format, laporan, helper klien
  public/                                                 pemetaan data respons publik
  supabase/                                               klien, auth, skema, HTTP, rate limit
  tickets/                                                validasi kode servis
  site.ts, content.ts, site-content.ts                    data identitas dan konten situs
  structured-data.ts                                      JSON-LD bisnis dan FAQ

supabase/migrations/                                      sumber skema, migrasi 001–038
scripts/verify-ticket-concurrency.mjs                     uji generator tiket paralel
```

Daftar route, tabel, dan helper dapat berubah. Kode di atas menjadi sumber kebenaran bila dokumentasi ini tertinggal.

## Alur data

### Situs publik

- Halaman publik merender konten dari komponen dan helper `lib/`.
- Konten yang dikelola admin dibaca dari Supabase pada halaman terkait; foto galeri memakai bucket Storage publik.
- API publik berada di `app/api/public/`. Endpoint mencakup booking, pelacakan status, testimoni, dan pemeriksaan garansi. Rate limit memakai RPC `consume_rate_limit` untuk endpoint yang memerlukannya.
- Form booking, kontak/WhatsApp, dan pemeriksaan status mempertahankan kontrak masing-masing; jangan mengganti tujuan tautan atau payload tanpa memeriksa pemakai.

### Dashboard admin

1. Halaman di `app/admin/(dashboard)/` memeriksa izin melalui `requireStaffPage()` atau `requireOwnerPage()`.
2. Server Component mengambil data melalui `createSupabaseServerClient()` dengan cookie sesi dan RLS aktif.
3. Manager Client Component mengelola interaksi lokal dan memanggil API melalui `apiRequest()` di `lib/admin/client-api.ts`.
4. Route Handler mengautentikasi staf, memeriksa izin, memvalidasi input, lalu menjalankan operasi Supabase dan membentuk respons dengan helper `lib/supabase/http.ts`.
5. Perubahan sensitif yang diwajibkan domain dicatat melalui `lib/admin/audit.ts`. Trigger dan RLS database tetap menjadi lapisan perlindungan tambahan.

Jangan memakai klien service role untuk operasi dashboard biasa: klien itu melewati RLS.

## Routing dan autentikasi

- `proxy.ts` menangani welcome gate untuk kunjungan pertama ke `/` dan pemeriksaan sesi untuk halaman `/admin/*`. Bot serta request RSC/prefetch dikecualikan dari welcome gate sesuai implementasi.
- Pengecualian login admin ditangani oleh `proxy.ts`.
- **API admin tidak dilindungi oleh proxy.** Setiap Route Handler wajib memeriksa sesi dan izin secara mandiri.
- Route nota cetak berada di `/admin/nota/[id]` dan `/admin/nota-pembayaran/[id]`; keduanya bukan modul navigasi dashboard.

## Hak akses

- Peran: `owner`, `admin`, `teknisi` (`lib/admin/types.ts`).
- Sumber izin: `lib/admin/access.ts`, `lib/admin/permissions-resolve.ts`, dan `staff_permissions`.
- Modul izin mencakup ringkasan, order, booking, pelanggan, perangkat, invoice, tarif, sparepart, garansi, testimoni, dan konten. Menu staf dibatasi untuk owner.
- API memakai `getStaffSession()` dan `requirePermission(session, module, action)` dari `lib/supabase/auth.ts`.
- Owner mendapat izin penuh. Kegagalan membaca izin non-owner harus tetap fail closed.
- Teknisi dibatasi pada order yang ditugaskan kepadanya oleh RLS dan aturan `lib/admin/order-access.ts`.

## Kontrak API

Untuk endpoint admin, pola umum:

1. `getStaffSession()`; tolak jika sesi tidak valid.
2. `requirePermission()` atau pemeriksaan owner sesuai aksi.
3. Validasi parameter dan body dengan skema di `lib/supabase/schemas.ts` serta `parseBody()`/`parseQuery()`.
4. Jalankan operasi melalui klien Supabase yang sesuai dan tangani error database.
5. Balas dengan `jsonOk()`, `jsonError()`, atau `dbErrorResponse()` dari `lib/supabase/http.ts`.

Komponen admin memakai `apiRequest()`, bukan `fetch()` langsung, agar penanganan respons mengikuti satu pola.

## Data dan migrasi

`supabase/migrations/001..038` adalah sumber kebenaran skema. Tabel inti:

- Operasional: `customers`, `devices`, `service_orders`, `service_status_history`, `service_bookings`.
- Inventaris: `spareparts`, `sparepart_costs`, `stock_movements`.
- Tagihan: `invoices`, `invoice_items`, `payments`, `service_warranties`.
- Tarif dan konten: `service_rates`, `rate_proposals`, `site_hero`, `service_offerings`, `gallery_items`, `testimonials`.
- Referral: `referral_codes` (kode, pemilik, diskon persen/nominal, masa aktif). Order menunjuk kode lewat `referral_code_id`; invoice menyimpan snapshot `referral_code` dan diskon diterapkan manual di invoice draft lewat tombol "Terapkan referral".
- Staf dan sistem: `profiles`, `staff_permissions`, `audit_logs`, `rate_limits`, `notifications`, `counters`, `service_attachments`.
- Telegram: `staff_telegram` (binding akun staf), `telegram_pending` (sesi laporan bot: langkah, jawaban, dan foto yang menunggu; hanya service role), dan `order_channel_posts` (peta satu order ke satu post channel + pesan diskusi). Laporan masuk lewat webhook `app/api/telegram/webhook/route.ts`: `/lapor` → pilih order → pilih status → bot menanyakan isian yang sama dengan popup dashboard (diagnosa/biaya/estimasi/kelengkapan/persetujuan/QC, lihat `lib/telegram/report.ts`), foto boleh dikirim kapan saja, lalu catatan memfinalisasi lewat RPC `telegram_apply_order_status_v2`. Catatan pelanggan disimpan di `service_status_history.public_note`, catatan internal (termasuk QC dan persetujuan) di `note`. Foto teknisi diunduh bot dan disimpan ke galeri order sebagai `after`, lalu dikirim sebagai komentar album di bawah post channel. Post unit ke channel **tidak** otomatis saat upload foto: staf menekan tombol "Posting ke Telegram" di halaman order (`app/api/admin/orders/[id]/channel-post/route.ts`), dan semua foto `before` (maks 6) dikirim sebagai album lewat `ensureOrderPost`.

Relasi utama: order mengacu ke pelanggan dan perangkat serta memiliki riwayat status, lampiran, invoice, dan garansi; booking dapat dikonversi menjadi order; invoice memiliki item dan pembayaran. Skema migrasi menentukan kardinalitas dan aksi hapus yang tepat.

- Tulis perubahan skema sebagai migrasi baru; jangan mengedit migrasi yang sudah ada.
- Terapkan dan verifikasi migrasi sebelum merilis kode yang bergantung padanya. Ikuti `docs/runbooks/2026-11-13-foundation-migrations.md`.
- RLS mulai di migrasi `002` dan ditambah atau diubah oleh migrasi `004`, `006`, `009`–`011`, `013`, `015`, `017`, `018`, `027`, dan `037`.
- Migrasi `037` mengunci RPC internal notifikasi dan policy insert; `038` menegakkan aturan perubahan status/serah terima order di database.
- Rate limit bersama memakai RPC `consume_rate_limit` dari migrasi `010`; kegagalan pemeriksaan harus menolak request.

## Aturan domain

Sumber kebenaran ada di `lib/admin/status-flow.ts`, `lib/admin/types.ts`, skema Zod, dan migrasi database. Jangan membuat alur paralel.

- Status order valid: `masuk`, `diagnosa`, `menunggu_persetujuan`, `dikerjakan`, `menunggu_sparepart`, `selesai`, `diambil`, `batal`.
- Status invoice: `draft`, `terkirim`, `lunas`, `batal`. `lunas` dihasilkan oleh sistem pembayaran, bukan dipilih staf.
- Status booking: `baru`, `dikonfirmasi`, `dijadwalkan`, `dibatalkan`.
- Kode servis baru: `NXD-YYMM-XXX-YYYY`. Constraint database di migrasi `007` masih menerima format lama `NXD-YYMM-XXXX`, tetapi validasi pelacakan publik di `lib/tickets/ticket-number.ts` hanya menerima format baru. Generator ada di migrasi `007`.
- Aplikasi membatasi perubahan order oleh teknisi ke `diagnosis`, `estimated_finish_at`, dan `status` melalui `lib/admin/order-access.ts`.
- Trigger `012` menolak perubahan `assigned_technician_id`, `customer_id`, `device_id`, `complaint`, `total_amount`, dan `equipment` untuk role teknisi. Trigger itu tidak memblokir semua kolom lain.
- Permintaan pembatalan tidak langsung mengubah status order; keputusan status mengikuti alur order.
- Data harga modal hanya untuk owner (`viewCost` non-owner selalu diabaikan) dan tidak boleh bocor ke respons staf lain.

## Integrasi dan keamanan

- Klien Supabase bersama: `lib/supabase/server.ts` untuk server, `client.ts` untuk browser, `admin.ts` untuk service role. Jangan membuat instance ad hoc.
- Variabel lingkungan dibaca lewat `lib/supabase/env.ts`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- Service role hanya di server. Klien service role melewati RLS; batasi penggunaannya pada kebutuhan route yang memang memerlukan akses tersebut dan batasi data yang dikembalikan.
- `next.config.ts` mengizinkan gambar bucket `gallery` dari host `NEXT_PUBLIC_SUPABASE_URL` pada saat build.
- Header keamanan HTTP ditetapkan di `next.config.ts`. CSP belum dipasang karena inventaris sumber skrip, font, gambar, dan koneksi eksternal belum lengkap.
- Aksi sensitif dicatat di `audit_logs` sesuai jalur domain.

## Build dan quality gate

Perintah proyek:

```bash
npm test
npx tsc --noEmit
npx eslint .
npm run build
```

Jalankan keempatnya untuk perubahan yang memengaruhi rilis; `AGENTS.md` memuat lingkup gate per jenis perubahan. Tes Vitest yang ada berfokus pada logika murni dan berjalan di Node, bukan tes integrasi database atau E2E.

## Gotcha Next.js

- Konfigurasi aktif mencakup `cacheComponents`, `reactCompiler`, dan `partialPrefetching`; baca panduan lokal Next di `node_modules/next/dist/docs/` sebelum mengubah pola Next.js.
- Data dinamis di halaman prerender perlu mengikuti panduan cache/akses dinamis versi Next yang terpasang. Jangan menambahkan `new Date()` atau akses request tanpa memastikan halaman memang memakai pola dinamis yang benar.
- Copyright footer sengaja statis `2026` karena batasan prerender proyek saat ini.
- Perubahan konfigurasi gambar eksternal perlu restart server development dan perlu tersedia saat build.

## Dokumentasi terkait

- `AGENTS.md`: aturan kerja, domain, keamanan, perintah.
- `DESIGN.md`: sistem visual situs publik dan dashboard.
- `README.md`: setup lokal dan checklist sebelum publikasi.
- `docs/runbooks/`: migrasi, quality gate, tarif, laporan, dan CMS.
- `docs/superpowers/plans/` dan `docs/superpowers/specs/`: rencana/desain fitur.
- `.taste-skill/`: artefak referensi desain, bukan kode aplikasi.
