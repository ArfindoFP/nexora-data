# ARCHITECTURE.MD — Nexora Data

## 1. Overview
Full-stack situs publik + dashboard admin layanan HP/laptop/PC/printer di Cakung, Jakarta Timur.
- **Framework**: Next.js 16 App Router, React 19, TypeScript, Tailwind v4 (via Turbopack)
- **Backend**: Supabase (Postgres + Auth + Realtime + Storage)
- **UI**: Komponen tangan dibuat di `components/admin/`, `components/home/`, `components/ui/`

## 2. Project Structure
```
app/                 — halaman RSC (public + admin)
  page.tsx           beranda
  layanan/           halaman layanan
  tarif/             halaman tarif
  faq/               halaman FAQ
  tentang/           halaman tentang
  kontak/            halaman kontak
  cek-status/        pelacakan tiket publik
  selamat-datang/    welcome gate kunjungan pertama
  admin/             dashboard (order, booking, pelanggan, perangkat, sparepart,
                     invoice, garansi, testimoni, staf)
  api/admin/         Route Handler admin (session + permission per route)
  api/public/        Route Handler publik (testimoni, pelacakan, rate limited)

components/
  home/              CTA, hero, layanan cards (public)
  admin/             shell dashboard, form, tabel, dialog
  ui/                primitif: Section, ButtonLink
  estimate.tsx       kalkulator estimasi biaya
  contact-form.tsx   form WhatsApp
  site-header.tsx    header tetap + menu seluler
  site-footer.tsx    footer dengan copyright

lib/
  site.ts            identitas bisnis, alamat, WhatsApp, peta, hours
  content.ts         layanan, proses, tarif cadangan, FAQ
  admin/             izin modul, alur status, format ticket, helper API klien
  tickets/           pola kode servis NXD-YYMM-XXX-YYYY
  supabase/          klien server.ts, client.ts, auth.ts, env.ts, rate-limit.ts
  media.ts           kredit foto, foto suasana
  structured-data.ts JSON-LD LocalBusiness & FAQPage

supabase/migrations/ 001–023 — skema sumber kebenaran (service_orders,
                         bookings, service_rates, site_content, service_attachments,
                         stock_movements, invoices, payments, service_warranties,
                         staff_permissions, rate_limits, audit_logs)

scripts/
  verify-ticket-concurrency.mjs  uji 20 tiket paralel (butuh env Supabase)
```

## 3. Data Flow
- **Public**: RSC → `lib/content.ts` → halaman statis + JSON-LD → Supabase (read-only RLS)
- **Admin**: Client component → `apiRequest()` (lib/admin/client-api.ts) → Route Handler →
  `requirePermission(session, module, action)` → Supabase (RLS) → audit_logs

## 4. Auth & Permissions
- `getStaffSession()` ambil session dari cookie `_ssn`
- `requirePermission(session, module, action)` cek RBAC: modul × view/manage/delete/viewCost
- Role: **Owner** (akses penuh), **Admin** (izin per modul), **Teknisi** (hanya order ditugaskan,
  field terbatas: diagnosis, estimated_finish_at, status)
- RLS policies: migrasi `002` + penyesuaian `006`/`009`/`013`

## 5. Database Schema (ringkasan)
Tabel utama & relasi:
- `service_orders` → `service_rates`, `staff_permissions`, `audit_logs`, `service_attachments`
- `bookings` → `service_orders` (1:1), `payments`
- `service_rates` → `invoices`
- `invoices` → `payments`, `service_warranties`
- `site_content` → bebas ( freely update via admin )
- `audit_logs` → trigger tiap perubahan data sensitif

Kunci: `service_orders.id`, `bookings.id`, `invoices.id`, `payments.id`
Indeks: `rate_limits` (ip + endpoint + timestamp), `audit_logs` (created_at)

## 6. API Contracts
Setiap Route Handler wajib urutannya:
1. `getStaffSession()` — ambil session
2. `requirePermission(session, module, action)` — cek izin
3. `parseBody`/`parseQuery` — zod schema dari `lib/supabase/schemas.ts`
4. Operasi Supabase
5. `dbErrorResponse` / `jsonOk` / `jsonError` dari `lib/supabase/http`

Publik endpoint: rate-limited via RPC `consume_rate_limit` (migrasi `010`).
API client dari komponen admin: `apiRequest()` di `lib/admin/client-api.ts` (return `{ ok, data | message }`).

## 7. Domain Rules (jangan dikarang sendiri)
- **Alur status**: `ORDER_FLOW` (`draft → confirmed → in_progress → finished → archived`)
  & `INVOICE_FLOW` (`draft → pending → paid → voided`)
- **Kode servis**: format `NXD-YYMM-XXX-YYYY` (contoh `NXD-2611-001-K9M4`); lama `NXD-YYMM-XXXX` masih diterima
- **Field teknisi**: hanya boleh update `diagnosis`, `estimated_finish_at`, `status`
- **Invoice lunas**: otomatis oleh sistem pembayaran — staf jangan manual pilih
- **Audit**: tiap aksi sensitif catat ke `audit_logs` lewat `lib/admin/audit.ts`

## 8. Middleware & Routing
- `proxy.ts`:
  - Welcome gate: kunjungan pertama ke `/` (skip bot, RSC/prefetch)
  - Guard sesi: `/admin/*` (tidak melindungi API — API handler wajib cek sendiri)
- API admin **tidak lewat proxy** — setiap Route Handler sendiri cek sesi & permission

## 9. Deployment & Ops
- **Hosting**: Vercel + Supabase remote
- **Env** (.env.local, gitignore): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY` (server hanya!)
- **Migrasi**: dulu (migrasi file), lalu kode sesudahnya (lihat runbook `docs/runbooks/`)
- **Quality gate**: `npm test` + `tsc --noEmit` + `eslint` + `build` harus bersih

## 10. Security
- Service role key **hanya di server**, bukan `NEXT_PUBLIC_`
- Rate limit publik: fail closed (gagal query → tolak)
- RLS per tabel, diasumsikan data sensitif tersepar
- OWASP Top Ten dasar: input sanitasi, header HTTP, transport security

## 11. Key Decisions & ADR
- `cacheComponents: true` + `reactCompiler` → tidak boleh `new Date()` di server component
- Footer copyright statis `2026` karena prerender constraints
- Welcomegate `proxy.ts` memisahkan kunjungan pertama dari guard admin
- Ticket format `NXD-YYMM-XXX-YYYY` dipakai di seluruh stack (migrasi `007`, validasi klien/server `lib/tickets/`)