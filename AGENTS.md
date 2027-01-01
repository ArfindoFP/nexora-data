<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Nexora Data — agent notes

Situs publik + dashboard admin servis HP/laptop/PC/printer di Cakung, Jakarta Timur. Next.js 16 App Router, React 19, Tailwind v4 (Turbopack), Supabase, zod. Semua komentar kode dan copy UI dalam **Bahasa Indonesia**.

## Commands

```bash
npm run dev            # dev server (Turbopack)
npm run build          # verifikasi produksi
npm test               # vitest (unit test murni)
npx next typegen       # wajib sebelum tsc di checkout baru/bersih
npx tsc --noEmit       # typecheck
npx eslint .           # lint (package.json: lint = "eslint")
```

Urutan CI (`.github/workflows/ci.yml`): `test` → `next typegen` → `tsc --noEmit` → `eslint .` → `build`.
Verifikasi lokal = `npm test` + `tsc --noEmit` + `eslint` (+ `build` untuk perubahan struktur halaman/Route Handler).

- Single test: `npx vitest run lib/admin/access.test.ts`. Test colocated `*.test.ts`, environment node, **murni logika tanpa database** — tidak ada test integrasi/E2E otomatis.

## Arsitektur

- **Halaman publik**: `app/` — beranda, `layanan`, `tarif`, `kontak`, `faq`, `tentang`, `booking`, `cek-status`, `selamat-datang`. Konten di `lib/content.ts`, `lib/site.ts`, `lib/site-content.ts`; JSON-LD di `lib/structured-data.ts`.
- **Admin dashboard**: `app/admin/(dashboard)/` — path Indonesia: `order`, `booking`, `penerimaan`, `pelanggan`, `perangkat`, `sparepart`, `invoice`, `garansi`, `tarif`, `konten`, `laporan`, `testimoni`, `staf`, `analitik`, `referral`. Komponen bersama di `components/admin/`.
- **`proxy.ts`** (middleware): welcome gate ke `/` (skip bot/RSC/prefetch) + guard `/admin/*`. **API admin TIDAK lewat proxy** — tiap Route Handler wajib cek sesi/permission sendiri.
- **API**: `app/api/admin/*`, `app/api/public/*`, `app/api/telegram/webhook/route.ts`. Pola: `getStaffSession()` → `requirePermission()` → `parseBody`/`parseQuery` (skema `lib/supabase/schemas.ts`) → `dbErrorResponse`/`jsonOk`/`jsonError`.
- **Klien → API**: komponen admin pakai `apiRequest()` dari `lib/admin/client-api.ts` (return `{ ok, data | message }`), bukan fetch mentah.
- **Nota cetak**: `app/admin/nota/[id]` dan `app/admin/nota-pembayaran/[id]` (tampilan cetak, bukan modul dashboard).
- **Foto**: bucket Supabase `gallery` (remote pattern di `next.config.ts` dari `NEXT_PUBLIC_SUPABASE_URL` saat build — URL env baru butuh restart dev); avatar Google `*.googleusercontent.com`.
- **UI admin**: token gelap `--bjork-*`/`--blk-*` di `app/globals.css`, scope `.nx-block`. Situs publik tetap terang. Sumber kebenaran: `DESIGN.md`. Primitive di `components/admin/ui.tsx` (`PageHeader`, `Card`, `Panel`, `Badge`, `StatStrip`, `EmptyState`) dan `components/admin/form-controls.tsx`.
- **Daftar panjang**: paginasi server lewat `?hal=&tampil=&cari=` (helper `lib/admin/list-params.ts`, komponen `components/admin/pager.tsx`, `components/admin/list-controls.tsx`). Ukuran 25/50/100/250 (default 25). Pencarian/filter/sort dihitung server untuk seluruh data RLS. Dropdown form ambil kandidat lewat Route Handler saat buka form.
- **Realtime**: `components/admin/realtime-refresher.tsx` dengar perubahan `service_orders` dan `service_bookings`, panggil `router.refresh()`.
- **Chart**: Recharts di `components/admin/chart-recharts.tsx`; komponen ringan server-safe di `components/admin/charts.tsx`.
- **Analytics**: GA4 lewat `lib/analytics/` (server-only `GA4_SERVICE_ACCOUNT_KEY`, `GA4_PROPERTY_ID`); tracking browser hanya jalan setelah consent (`lib/analytics/consent.ts`, localStorage), jangan kirim event tanpa cek consent.

## Supabase

- **Migrasi**: `supabase/migrations/001..052` = sumber skema. Tabel inti: `profiles`, `customers`, `devices`, `service_orders`, `service_status_history`, `service_bookings`, `service_rates`, `rate_proposals`, `spareparts`, `sparepart_costs`, `sparepart_categories`, `stock_movements`, `invoices`, `invoice_items`, `payments`, `service_warranties`, `testimonials`, `service_attachments`, `site_hero`, `service_offerings`, `gallery_items`, `staff_permissions`, `rate_limits`, `audit_logs`, `notifications`, `counters`, `referral_codes`, `staff_telegram`, `telegram_pending`, `order_channel_posts`. RLS di `002` + policy tambahan di beberapa migrasi. Migrasi `037` kunci RPC notifikasi; `038` paksa status/serah terima order; `041` allowlist kolom teknisi; `042` scope invoice teknisi; `047` tolak overpay; `048` kunci invoice item; `049` RPC `update_staff_access`; `050` ringkasan sparepart; `051` alasan pembatalan (`cancellation_reason_type`, `service_orders.cancellation_reason`/`cancellation_note`) + `change_order_status`; `052` fix `change_order_status`. **Ubah skema = migrasi baru, jangan edit migrasi lama**. Deploy: migrasi dulu, kode sesudah (`docs/runbooks/2026-11-13-foundation-migrations.md`).
- **Klien**: `lib/supabase/server.ts` (server), `client.ts` (browser), `admin.ts` (service role), `auth.ts` (`getStaffSession`, `requirePermission`). Jangan buat instance sendiri.
- **Env**: `.env.local` (gitignore, lihat `.env.example`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, Telegram server-only (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_BOOTSTRAP_SECRET`, `TELEGRAM_CHANNEL_ID`). Akses lewat `lib/supabase/env.ts`. Service role key **hanya server**, jangan `NEXT_PUBLIC_`.
- **Rate limit**: endpoint publik pakai `lib/supabase/rate-limit.ts` → RPC `consume_rate_limit` (migrasi `010`), batas lintas instance. Gagal query = tolak (fail closed).

## Aturan domain (jangan dikarang sendiri)

- **Alur status**: `lib/admin/status-flow.ts` (`ORDER_FLOW`, `INVOICE_FLOW`) = satu sumber kebenaran UI/API/trigger DB (migrasi `005`). `lunas` invoice hanya otomatis dari sistem pembayaran — tidak boleh dipilih staf.
- **Kode servis**: format baru `NXD-YYMM-XXX-YYYY` (contoh `NXD-2611-001-K9M4`). Constraint DB migrasi `007` masih terima format lama `NXD-YYMM-XXXX`, tapi validasi pelacakan publik `lib/tickets/ticket-number.ts` hanya terima format baru.
- **Permission**: `lib/admin/access.ts` — modul × `view/manage/delete/viewCost`. Harga modal (`viewCost`) owner-only; nilai non-owner diabaikan. Modul `staf` owner-only. Guard: `requireStaffPage()` / `requireOwnerPage()` di `lib/admin/guard.ts`.
- **Role teknisi**: lihat order dengan `assigned_technician_id` = dirinya (RLS `009` + `lib/admin/order-access.ts`). App batasi perubahan ke `diagnosis`, `estimated_finish_at`, `status`. Trigger `012`/`041` tolak perubahan kolom terlarang (`assigned_technician_id`, `customer_id`, `device_id`, `complaint`, `total_amount`, `equipment`, dll — lihat migrasi). Aksi sensitif dicatat `lib/admin/audit.ts` → `audit_logs`.
- **Pembatalan**: alasan wajib dari enum `cancellation_reason_type` (`051`), tercatat di `service_orders.cancellation_reason`/`cancellation_note` (catatan wajib ≥10 karakter untuk alasan `other`). RPC `change_order_status` versi terbaru ada di `052`.
- **Referral**: tabel `referral_codes` (kode, pemilik, diskon persen/nominal, masa aktif). Order tunjuk kode lewat `referral_code_id`; invoice simpan snapshot `referral_code` dan diskon diterapkan manual di invoice draft lewat tombol "Terapkan referral".
- **Telegram**: `staff_telegram` (binding staf), `telegram_pending` (sesi laporan bot, hanya service role), `order_channel_posts` (peta order→post channel). Webhook `app/api/telegram/webhook/route.ts`: `/lapor` → pilih order → pilih status → bot tanya isian (diagnosa/biaya/estimasi/kelengkapan/persetujuan/QC, `lib/telegram/report.ts`), foto kapan saja, finalisasi lewat RPC `telegram_apply_order_status_v2`. Catatan pelanggan di `service_status_history.public_note`, internal di `note`. Foto teknisi diunduh bot → galeri order sebagai `after` → komentar album di post channel. Post unit **tidak** otomatis saat upload: staf tekan "Posting ke Telegram" (`app/api/admin/orders/[id]/channel-post/route.ts`), foto `before` (maks 6) via `ensureOrderPost`.

## Gotcha Next.js

`cacheComponents`, `reactCompiler`, `partialPrefetching` aktif. Jangan pakai `new Date()` / data dinamis di server component saat prerender — copyright footer sengaja statis `2026`. Baca panduan di `node_modules/next/dist/docs/` sebelum tulis kode Next.

## Aturan repo

- Sebelum menulis/mengubah kode UI: cek dan pakai skill yang relevan (frontend design, Tailwind, Next/React, motion, review, aksesibilitas).
- Pertahankan logika bisnis, fetching, routing, dan tautan WhatsApp yang ada.
- Ikuti `DESIGN.md`: publik terang navy/biru elektrik; admin gelap metallic di `.nx-block`. Jangan tukar token admin ke publik. Jangan pakai warna lama `#090B10`, `#121722`, `#1D56C9`, `#3B82F6` sebagai token aktif.
- Motion baru: transisi singkat `200ms–400ms`, dukung `prefers-reduced-motion`. Jangan ubah durasi animasi lama secara massal.

## Referensi lain

- `README.md` — struktur file & checklist "sebelum publikasi" (harga, `site.url`, foto placeholder Wikimedia, koordinat peta).
- `docs/runbooks/` — runbook deploy migrasi, quality gate (test+typecheck+lint+build wajib bersih, RBAC matrix), tarif approval, CMS konten.
- `docs/superpowers/plans|specs/` — rencana & desain fitur lama; baca kalau sentuh area terkait.
- `ARCHITECTURE.md` — struktur & alur.
- `.taste-skill/` artefak skill desain (screenshot & direction), bukan kode app — jangan diubah.
- `scripts/verify-ticket-concurrency.mjs` — uji 20 tiket paralel, butuh env Supabase.
- Path alias `@/*` = root repo (`tsconfig.json`).
