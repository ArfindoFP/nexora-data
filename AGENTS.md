<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Nexora Data — agent notes

Situs publik + dashboard admin untuk servis HP/laptop/PC/printer di Cakung, Jakarta Timur. Next.js 16 App Router, React 19, Tailwind v4 (via Turbopack), Supabase, zod. Semua komentar kode dan copy UI dalam **Bahasa Indonesia**.

## Commands

```bash
npm run dev            # dev server (Turbopack)
npm run build          # verifikasi produksi
npm test               # vitest (unit test murni)
npx tsc --noEmit       # typecheck
npx eslint .           # lint (package.json: lint = "eslint")
```

Verifikasi = `npm test` + `tsc --noEmit` + `eslint` (+ `build` untuk perubahan struktur halaman/Route Handler).

- Single test: `npx vitest run lib/admin/access.test.ts`. Test colocated `*.test.ts` di seluruh repo, environment node, **murni logika tanpa database** — tidak ada test integrasi/E2E otomatis.

## Arsitektur

- **Halaman publik**: `app/` — beranda, `layanan`, `tarif`, `kontak`, `faq`, `tentang`, `booking`, `cek-status`, `selamat-datang` (welcome gate). Konten bisnis di `lib/content.ts` + `lib/site.ts`; JSON-LD di `lib/structured-data.ts`.
- **Admin**: `app/admin/(dashboard)/` dengan path bahasa Indonesia (`order`, `booking`, `penerimaan`, `pelanggan`, `perangkat`, `sparepart`, `invoice`, `garansi`, `tarif`, `konten`, `laporan`, `testimoni`, `staf`). Komponen admin bersama di `components/admin/`; manager tiap modul dapat berada di direktori route-nya.
- **`proxy.ts`** (middleware) mengurus dua hal: welcome-gate kunjungan pertama ke `/` (skip untuk bot, RSC/prefetch) dan guard sesi untuk `/admin/*`. **API admin TIDAK lewat proxy** — setiap Route Handler wajib cek sesi & permission sendiri (lihat `app/api/admin/orders/route.ts` sebagai pola).
- **API**: `app/api/admin/*` dan `app/api/public/*`. Pola wajib: `getStaffSession()` → `requirePermission(session, module, action)` → `parseBody`/`parseQuery` (skema zod di `lib/supabase/schemas.ts`) → `dbErrorResponse`/`jsonOk`/`jsonError` dari `lib/supabase/http`.
- **Klien → API** dari komponen admin memakai `apiRequest()` di `lib/admin/client-api.ts` (balikan `{ ok, data | message }`), bukan fetch mentah.
- **Nota cetak**: `app/admin/nota/[id]` dan `app/admin/nota-pembayaran/[id]` (tampilan cetak, bukan modul dashboard).
- **Galeri konten**: foto di bucket publik Supabase; `next.config.ts` mendaftarkan remote pattern dari `NEXT_PUBLIC_SUPABASE_URL` saat build — URL env baru butuh restart dev server.
- **UI admin**: token gelap `--bjork-*`/`--blk-*` di `app/globals.css`, hanya aktif di dalam `.nx-block` (`components/ui/app-dashboard-shell-utils/app-block-kit.tsx`). Situs publik tetap terang (`--color-paper`/`--color-ink`). Sumber kebenaran visual: `DESIGN.md`. Primitive bersama ada di `components/admin/ui.tsx` (`PageHeader`, `Card`, `Panel`, `Badge`, `StatStrip`, `EmptyState`, skeleton) dan `components/admin/form-controls.tsx`.
- **Daftar panjang**: daftar admin memakai paginasi server lewat query URL `?hal=&tampil=&cari=` (helper `lib/admin/list-params.ts`, komponen `components/admin/pager.tsx`, `ListSearch`/`ListSelect` di `components/admin/list-controls.tsx`) pada order, invoice, pelanggan, booking, perangkat, garansi, dan testimoni. Ukuran baris 25/50/100/250 (default 25); filter/sort tiap modul ikut di URL. Pencarian, filter, sort, dan `StatStrip` dihitung di server/database untuk seluruh data sesuai RLS, bukan hanya halaman aktif. Kandidat dropdown form diambil saat form dibuka lewat Route Handler (`/api/admin/customers`, `/api/admin/devices`, `/api/admin/referrals`, `/api/admin/invoices/candidates`, `/api/admin/warranties/candidates`).
- **Realtime**: `components/admin/realtime-refresher.tsx` mendengarkan perubahan `service_orders` dan `service_bookings`, lalu memanggil `router.refresh()`.
- **Chart**: Recharts untuk area/bar/donut di `components/admin/chart-recharts.tsx`; `components/admin/charts.tsx` menyimpan komponen ringan server-safe (sparkline, rank bar, progress, empty).

## Supabase

- `supabase/migrations/001..038` = sumber kebenaran skema. Tabel inti: `profiles`, `customers`, `devices`, `service_orders`, `service_status_history`, `service_bookings`, `service_rates`, `rate_proposals`, `spareparts`, `sparepart_costs`, `stock_movements`, `invoices`, `invoice_items`, `payments`, `service_warranties`, `testimonials`, `service_attachments`, `site_hero`/`service_offerings`/`gallery_items`, `staff_permissions`, `rate_limits`, `audit_logs`, `notifications`, `counters`. RLS di `002`, ditambah policy di `004`/`006`/`009`/`010`/`011`/`013`/`015`/`017`/`018`/`027`/`037`. Migrasi `037` mengunci RPC internal notifikasi dan policy insert; `038` menegakkan aturan perubahan status/serah terima order di database. Ringkasan relasi ada di `ARCHITECTURE.md`. Jika mengubah skema, tulis migrasi baru, jangan ubah migrasi lama. Urutan deploy: migrasi dulu, kode sesudahnya (lihat `docs/runbooks/2026-11-13-foundation-migrations.md`).
- Klien Supabase di `lib/supabase/`: `server.ts` (server component/Route Handler), `client.ts` (browser), `auth.ts` (`getStaffSession`, `requirePermission`). Jangan buat instance sendiri.
- Env di `.env.local` (di-gitignore): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Akses lewat helper `lib/supabase/env.ts` (error jelas jika kosong). Service role key **hanya server, jangan pernah `NEXT_PUBLIC_`**.
- Rate limit endpoint publik memakai `lib/supabase/rate-limit.ts` → RPC `consume_rate_limit` (migrasi `010`), jadi batas berlaku lintas instance. Gagal query = tolak (fail closed).

## Aturan domain (jangan dikarang sendiri)

- **Alur status order/invoice** disimpan di `lib/admin/status-flow.ts` (`ORDER_FLOW`, `INVOICE_FLOW`) sebagai satu sumber kebenaran untuk UI, API, dan trigger DB (migrasi `005`). `lunas` untuk invoice hanya dihasilkan otomatis oleh sistem pembayaran — tidak boleh dipilih staf.
- **Kode servis** baru berformat `NXD-YYMM-XXX-YYYY` (contoh `NXD-2611-001-K9M4`). Constraint database di migrasi `007` masih menerima format lama `NXD-YYMM-XXXX`, tetapi validasi pelacakan publik di `lib/tickets/ticket-number.ts` hanya menerima format baru.
- **Permission** di `lib/admin/access.ts`: modul × `view/manage/delete/viewCost`. Harga modal (`viewCost`) resmi owner-only; nilai non-owner diabaikan; modul `staf` hanya untuk owner. Guard halaman: `requireStaffPage()` / `requireOwnerPage()` di `lib/admin/guard.ts`.
- **Role teknisi** hanya melihat order dengan `assigned_technician_id` = dirinya (RLS `009` + `lib/admin/order-access.ts`). Aplikasi membatasi perubahan order ke `diagnosis`, `estimated_finish_at`, `status` (`lib/admin/order-access.ts`). Trigger `012` menolak perubahan pada `assigned_technician_id`, `customer_id`, `device_id`, `complaint`, `total_amount`, dan `equipment`; trigger ini tidak memblokir semua kolom lain. Aksi sensitif dicatat lewat `lib/admin/audit.ts` ke `audit_logs`.

## Gotcha Next.js

`cacheComponents: true` aktif (plus `reactCompiler`, `partialPrefetching`). Tidak boleh pakai `new Date()` / data dinamis di server component saat prerender — copyright footer sengaja statis `2026`. Baca panduan terkait di `node_modules/next/dist/docs/` sebelum menulis kode Next.

## Referensi lain

- `README.md` — struktur file & checklist "sebelum publikasi" (harga, `site.url`, foto placeholder Wikimedia, koordinat peta).
- `docs/runbooks/` — runbook deploy migrasi, quality gate (test+typecheck+lint+build wajib bersih, RBAC matrix), tarif approval, CMS konten.
- `docs/superpowers/plans|specs/` — rencana & desain fitur lama; baca kalau menyentuh area terkait.
- `.taste-skill/` hanya artefak skill desain (screenshot & direction), bukan kode app — jangan diubah.
- `scripts/verify-ticket-concurrency.mjs` — uji 20 tiket paralel, butuh env Supabase.
- Path alias `@/*` = root repo (`tsconfig.json`).

# Project Rules & Skill Usage — Nexora Data

## Team docs
`TEAM.md`, `docs/task-ledger.md`, dan `docs/decisions/` sudah dihapus (disengaja). Konteks tim sekarang ada di `AGENTS.md` (aturan kerja), `ARCHITECTURE.md` (struktur dan alur), dan `DESIGN.md` (identitas visual). Rencana dan desain fitur ada di `docs/superpowers/`.

## 1. Mandatory Skill Discovery
Sebelum mulai menulis atau mengubah kode apa pun:
- Periksa daftar `skills` yang tersedia di sistem/lingkungan kerja ini.
- Muat dan gunakan (`load`/`invoke`) semua *skill* yang relevan dengan tugas saat ini, terutama yang berkaitan dengan **Frontend Design, UI/UX Architecture, Tailwind CSS, Next.js/React, dan Web Animation/Motion**.
- Jika ada *skill* terkait *code review* atau *accessibility*, aktifkan juga sebelum menyelesaikan tugas.

## 2. Identitas visual
- Pertahankan seluruh logika bisnis, *fetching data*, *routing*, dan tautan WhatsApp yang sudah ada.
- Ikuti `DESIGN.md`: situs publik memakai tema terang dengan navy dan biru elektrik; dashboard admin memakai tema gelap metallic yang tokennya di-scope dalam `.nx-block`. Jangan menerapkan token admin ke situs publik.
- Pertahankan token warna yang sudah ada di `app/globals.css`; jangan memakai warna lama `#090B10`, `#121722`, `#1D56C9`, atau `#3B82F6` sebagai sumber token aktif.
- Untuk motion baru, gunakan transisi singkat sekitar `200ms–400ms` bila sesuai konteks, dan dukung `prefers-reduced-motion`. Jangan mengubah durasi animasi yang sudah ada secara massal; beberapa reveal konten memang lebih panjang.
