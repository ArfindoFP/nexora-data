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

- **Halaman publik**: `app/` — beranda, `layanan`, `tarif`, `kontak`, `faq`, `tentang`, `cek-status`, `selamat-datang` (welcome gate). Konten bisnis di `lib/content.ts` + `lib/site.ts`; JSON-LD di `lib/structured-data.ts`.
- **Admin**: `app/admin/(dashboard)/` dengan path bahasa Indonesia (`order`, `booking`, `penerimaan`, `pelanggan`, `perangkat`, `sparepart`, `invoice`, `garansi`, `tarif`, `konten`, `laporan`, `testimoni`, `staf`). Client component per modul di `components/admin/`.
- **`proxy.ts`** (middleware) mengurus dua hal: welcome-gate kunjungan pertama ke `/` (skip untuk bot, RSC/prefetch) dan guard sesi untuk `/admin/*`. **API admin TIDAK lewat proxy** — setiap Route Handler wajib cek sesi & permission sendiri (lihat `app/api/admin/orders/route.ts` sebagai pola).
- **API**: `app/api/admin/*` dan `app/api/public/*`. Pola wajib: `getStaffSession()` → `requirePermission(session, module, action)` → `parseBody`/`parseQuery` (skema zod di `lib/supabase/schemas.ts`) → `dbErrorResponse`/`jsonOk`/`jsonError` dari `lib/supabase/http`.
- **Klien → API** dari komponen admin memakai `apiRequest()` di `lib/admin/client-api.ts` (balikan `{ ok, data | message }`), bukan fetch mentah.
- **Nota cetak**: `app/admin/nota/[id]` dan `app/admin/nota-pembayaran/[id]` (tampilan cetak, bukan modul dashboard).
- **Galeri konten**: foto di bucket publik Supabase; `next.config.ts` mendaftarkan remote pattern dari `NEXT_PUBLIC_SUPABASE_URL` saat build — URL env baru butuh restart dev server.

## Supabase

- `supabase/migrations/001..023` = sumber kebenaran skema (`service_orders`, `bookings`, `service_rates`, `site_content`, `service_attachments`, `stock_movements`, `invoices`, `payments`, `service_warranties`, `staff_permissions`, `rate_limits`, `audit_logs`, dll; lihat nama file migrasi untuk daftar lengkap). RLS ada di `002` + penyesuaian di `006`/`009`/`013`. Jika mengubah skema, tulis migrasi baru — jangan ubah migrasi lama. Urutan deploy: migrasi dulu, kode sesudahnya (lihat `docs/runbooks/2026-11-13-foundation-migrations.md`).
- Klien Supabase di `lib/supabase/`: `server.ts` (server component/Route Handler), `client.ts` (browser), `auth.ts` (`getStaffSession`, `requirePermission`). Jangan buat instance sendiri.
- Env di `.env.local` (di-gitignore): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Akses lewat helper `lib/supabase/env.ts` (error jelas jika kosong). Service role key **hanya server, jangan pernah `NEXT_PUBLIC_`**.
- Rate limit endpoint publik memakai `lib/supabase/rate-limit.ts` → RPC `consume_rate_limit` (migrasi `010`), jadi batas berlaku lintas instance. Gagal query = tolak (fail closed).

## Aturan domain (jangan dikarang sendiri)

- **Alur status order/invoice** disimpan di `lib/admin/status-flow.ts` (`ORDER_FLOW`, `INVOICE_FLOW`) sebagai satu sumber kebenaran untuk UI, API, dan trigger DB (migrasi `005`). `lunas` untuk invoice hanya dihasilkan otomatis oleh sistem pembayaran — tidak boleh dipilih staf.
- **Kode servis** berformat `NXD-YYMM-XXX-YYYY` (contoh `NXD-2611-001-K9M4`); format lama `NXD-YYMM-XXXX` tetap diterima saat pelacakan. Validasi klien/server memakai `lib/tickets/ticket-number.ts`, generator ada di migrasi `007`.
- **Permission** di `lib/admin/access.ts`: modul × `view/manage/delete/viewCost`. `viewCost` menyembunyikan harga modal dari admin; modul `staf` hanya untuk owner. Guard halaman: `requireStaffPage()` / `requireOwnerPage()` di `lib/admin/guard.ts`.
- **Role teknisi** hanya melihat order dengan `assigned_technician_id` = dirinya (RLS `009` + `lib/admin/order-access.ts`) dan hanya boleh mengubah `diagnosis`, `estimated_finish_at`, `status`; trigger DB menolak field lain dengan `ORDER_FIELD_FORBIDDEN`. Aksi sensitif dicatat lewat `lib/admin/audit.ts` ke `audit_logs`.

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
Baca `TEAM.md` sebelum kerja. Update `docs/task-ledger.md` saat eksekusi. Keputusan sulit dibalik → `docs/decisions/`.

## 1. Mandatory Skill Discovery
Sebelum mulai menulis atau mengubah kode apa pun:
- Periksa daftar `skills` yang tersedia di sistem/lingkungan kerja ini.
- Muat dan gunakan (`load`/`invoke`) semua *skill* yang relevan dengan tugas saat ini, terutama yang berkaitan dengan **Frontend Design, UI/UX Architecture, Tailwind CSS, Next.js/React, dan Web Animation/Motion**.
- Jika ada *skill* terkait *code review* atau *accessibility*, aktifkan juga sebelum menyelesaikan tugas.

## 2. Design Identity (Dark Tech Metallic)
- Pertahankan seluruh logika bisnis, *fetching data*, *routing*, dan tautan WhatsApp yang sudah ada.
- Gunakan tema gelap (*Obsidian Black* `#090B10`, *Carbon Slate* `#121722`) dengan aksen *Nexora Royal Blue* (`#1D56C9`), *Electric Blue* (`#3B82F6`), dan *Chrome Silver* (`#CBD5E1`).
- Pastikan semua animasi (*motion*) menggunakan durasi `200ms–400ms` dan mendukung `prefers-reduced-motion`.
