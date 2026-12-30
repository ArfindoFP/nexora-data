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

- **Halaman publik**: `app/` — beranda, `layanan`, `tarif`, `kontak`, `faq`, `tentang`, `booking`, `cek-status`, `selamat-datang`. Konten di `lib/content.ts`, `lib/site.ts`, `lib/site-content.ts`; JSON-LD di `lib/structured-data.ts`.
- **Admin dashboard**: `app/admin/(dashboard)/` — path Indonesia: `order`, `booking`, `penerimaan`, `pelanggan`, `perangkat`, `sparepart`, `invoice`, `garansi`, `tarif`, `konten`, `laporan`, `testimoni`, `staf`, `analitik`, `referral`. Komponen bersama di `components/admin/`.
- **`proxy.ts`** (middleware): welcome gate ke `/` (skip bot/RSC/prefetch) + guard `/admin/*`. **API admin TIDAK lewat proxy** — tiap Route Handler wajib cek sesi/permission sendiri.
- **API**: `app/api/admin/*` dan `app/api/public/*`. Pola: `getStaffSession()` → `requirePermission()` → `parseBody`/`parseQuery` (skema `lib/supabase/schemas.ts`) → `dbErrorResponse`/`jsonOk`/`jsonError`.
- **Klien → API**: komponen admin pakai `apiRequest()` dari `lib/admin/client-api.ts` (return `{ ok, data | message }`), bukan fetch mentah.
- **Nota cetak**: `app/admin/nota/[id]` dan `app/admin/nota-pembayaran/[id]` (tampilan cetak 80mm thermal, bukan modul dashboard).
- **Foto**: bucket Supabase `gallery`, remote pattern di `next.config.ts` dari `NEXT_PUBLIC_SUPABASE_URL` saat build — URL env baru butuh restart dev.
- **UI admin**: token gelap `--bjork-*`/`--blk-*` di `app/globals.css`, scope `.nx-block`. Situs publik tetap terang. Sumber kebenaran: `DESIGN.md`. Primitive di `components/admin/ui.tsx` (`PageHeader`, `Card`, `Panel`, `Badge`, `StatStrip`, `EmptyState`) dan `components/admin/form-controls.tsx`.
- **Daftar panjang**: paginasi server lewat `?hal=&tampil=&cari=` (helper `lib/admin/list-params.ts`, komponen `components/admin/pager.tsx`, `components/admin/list-controls.tsx`). Ukuran 25/50/100/250 (default 25). Pencarian/filter/sort dihitung server untuk seluruh data RLS. Dropdown form ambil kandidat lewat Route Handler saat buka form.
- **Realtime**: `components/admin/realtime-refresher.tsx` dengar perubahan `service_orders` dan `service_bookings`, panggil `router.refresh()`.
- **Chart**: Recharts di `components/admin/chart-recharts.tsx`; komponen ringan server-safe di `components/admin/charts.tsx`.

## Supabase

- **Migrasi**: `supabase/migrations/001..038` = sumber skema. Tabel: `profiles`, `customers`, `devices`, `service_orders`, `service_status_history`, `service_bookings`, `service_rates`, `rate_proposals`, `spareparts`, `sparepart_costs`, `stock_movements`, `invoices`, `invoice_items`, `payments`, `service_warranties`, `testimonials`, `service_attachments`, `site_hero`, `service_offerings`, `gallery_items`, `staff_permissions`, `rate_limits`, `audit_logs`, `notifications`, `counters`, `referral_codes`, `staff_telegram`, `telegram_pending`, `order_channel_posts`. RLS di `002` + policy di `004`/`006`/`009`-`011`/`013`/`015`/`017`/`018`/`027`/`037`. Migrasi `037` kunci RPC notifikasi/policy insert; `038` paksa aturan status/serah terima order di DB. Ubah skema = migrasi baru. Deploy: migrasi dulu, kode sesudah (runbook `docs/runbooks/2026-11-13-foundation-migrations.md`).
- **Klien**: `lib/supabase/server.ts` (server), `client.ts` (browser), `admin.ts` (service role), `auth.ts` (`getStaffSession`, `requirePermission`). Jangan buat instance sendiri.
- **Env**: `.env.local` (gitignore): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Akses lewat `lib/supabase/env.ts`. Service role key **hanya server**, jangan `NEXT_PUBLIC_`.
- **Rate limit**: endpoint publik pakai `lib/supabase/rate-limit.ts` → RPC `consume_rate_limit` (migrasi `010`), batas lintas instance. Gagal query = tolak (fail closed).

## Aturan domain (jangan dikarang sendiri)

- **Alur status**: `lib/admin/status-flow.ts` (`ORDER_FLOW`, `INVOICE_FLOW`) = satu sumber kebenaran UI/API/trigger DB (migrasi `005`). `lunas` invoice hanya otomatis dari sistem pembayaran — tidak boleh dipilih staf.
- **Kode servis**: format baru `NXD-YYMM-XXX-YYYY` (contoh `NXD-2611-001-K9M4`). Constraint DB migrasi `007` masih terima format lama `NXD-YYMM-XXXX`, tapi validasi pelacakan publik `lib/tickets/ticket-number.ts` hanya terima format baru.
- **Permission**: `lib/admin/access.ts` — modul × `view/manage/delete/viewCost`. Harga modal (`viewCost`) owner-only; nilai non-owner diabaikan. Modul `staf` owner-only. Guard: `requireStaffPage()` / `requireOwnerPage()` di `lib/admin/guard.ts`.
- **Role teknisi**: lihat order dengan `assigned_technician_id` = dirinya (RLS `009` + `lib/admin/order-access.ts`). App batasi perubahan ke `diagnosis`, `estimated_finish_at`, `status`. Trigger `012` tolak perubahan `assigned_technician_id`, `customer_id`, `device_id`, `complaint`, `total_amount`, `equipment`; tidak blokir semua kolom lain. Aksi sensitif dicatat `lib/admin/audit.ts` → `audit_logs`.
- **Referral**: tabel `referral_codes` (kode, pemilik, diskon persen/nominal, masa aktif). Order tunjuk kode lewat `referral_code_id`; invoice simpan snapshot `referral_code` dan diskon diterapkan manual di invoice draft lewat tombol "Terapkan referral".
- **Telegram**: `staff_telegram` (binding staf), `telegram_pending` (sesi laporan bot: langkah/jawaban/foto menunggu, hanya service role), `order_channel_posts` (peta order→post channel+pesan diskusi). Laporan masuk webhook `app/api/telegram/webhook/route.ts`: `/lapor` → pilih order → pilih status → bot tanya isian popup dashboard (diagnosa/biaya/estimasi/kelengkapan/persetujuan/QC, `lib/telegram/report.ts`), foto kapan saja, catatan finalisasi lewat RPC `telegram_apply_order_status_v2`. Catatan pelanggan di `service_status_history.public_note`, internal (QC/persetujuan) di `note`. Foto teknisi diunduh bot→galeri order sebagai `after`→kirim komentar album di bawah post channel. Post unit **tidak** otomatis saat upload foto: staf tekan "Posting ke Telegram" di halaman order (`app/api/admin/orders/[id]/channel-post/route.ts`), foto `before` (maks 6) kirim album lewat `ensureOrderPost`.

## Gotcha Next.js

`cacheComponents`, `reactCompiler`, `partialPrefetching` aktif. Jangan pakai `new Date()` / data dinamis di server component saat prerender — copyright footer sengaja statis `2026`. Baca panduan di `node_modules/next/dist/docs/` sebelum tulis kode Next.

## Referensi lain

- `README.md` — struktur file & checklist "sebelum publikasi" (harga, `site.url`, foto placeholder Wikimedia, koordinat peta).
- `docs/runbooks/` — runbook deploy migrasi, quality gate (test+typecheck+lint+build wajib bersih, RBAC matrix), tarif approval, CMS konten.
- `docs/superpowers/plans|specs/` — rencana & desain fitur lama; baca kalau sentuh area terkait.
- `.taste-skill/` artefak skill desain (screenshot & direction), bukan kode app — jangan diubah.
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
