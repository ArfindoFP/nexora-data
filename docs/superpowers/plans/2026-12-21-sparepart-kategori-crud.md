# Kategori Sparepart Wajib + CRUD Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kategori sparepart menjadi wajib, tersimpan di tabel master yang bisa ditambah/diedit/dihapus, dan setiap kategori punya kode awalan SKU sendiri.

**Architecture:** Tabel `public.sparepart_categories` menjadi sumber daftar kategori; `spareparts.category` jadi NOT NULL + FK `ON UPDATE CASCADE ON DELETE RESTRICT`. API admin CRUD kategori + endpoint sparepart lama disesuaikan. Form sparepart memakai `<select required>` dari tabel, dengan panel "Kelola kategori".

**Tech Stack:** Next.js 16 App Router, React 19, Supabase Postgres/RLS, Zod 4, Tailwind v4, Vitest.

**Spec:** Keputusan user di percakapan: kategori wajib; panel kelola kategori untuk tambah/edit/hapus; edit nama ikut memindahkan sparepart; hapus ditolak jika masih dipakai; kategori baru punya kode SKU 2–6 huruf kapital. SKU sparepart lama tidak berubah saat kategori diedit.

## Global Constraints

- Semua komentar dan copy UI dalam Bahasa Indonesia.
- Migrasi baru `supabase/migrations/045_sparepart_categories.sql`; jangan ubah migrasi lama.
- Jangan sentuh `app/admin/nota-pembayaran/[id]/page.tsx` (perubahan user).
- Urutan deploy: migrasi dulu, kode sesudahnya.
- Pola API wajib: `getStaffSession()` → `requirePermission()` → `parseBody`/`parseQuery` → `dbErrorResponse`/`jsonOk`/`jsonError`.
- Klien admin memakai `apiRequest()`.

## Review Focus

- Hapus kategori yang masih dipakai sparepart → ditolak 409 dengan pesan jelas, termasuk jika lolos pre-check dan kena FK.
- Hapus kategori terakhir → ditolak (minimal satu kategori tersisa).
- Rename kategori → semua sparepart terkait ikut pindah, SKU tidak berubah.
- Nama kategori duplikat beda huruf besar/kecil → ditolak; kode duplikat/format salah → ditolak.
- Form tambah sparepart tanpa kategori → tombol/kategori wajib menolak; payload API tanpa kategori ditolak 422.
- Kategori berubah saat buat sparepart tapi SKU sudah diedit manual → SKU manual tidak ditimpa.

### Task 1: Migrasi tabel kategori + constraint

**Files:**
- Create: `supabase/migrations/045_sparepart_categories.sql`

- [ ] Tulis tabel `sparepart_categories` (`id`, `name`, `code`, `created_at`, `updated_at`) + unique name/code + check kode `^[A-Z]{2,6}$`, trigger `set_updated_at`.
- [ ] Seed 8 kategori: `LCD / Layar`(LCD), `Baterai`(BAT), `Keyboard`(KBD), `RAM`(RAM), `SSD`(SSD), `Konektor`(KON), `Mesin`(MSN), `Aksesori`(AKS).
- [ ] Backfill alias lama `spareparts.category` (minimal `LCD` → `LCD / Layar`), lalu `alter column category set not null` dan tambah FK `spareparts_category_fkey` (`on update cascade on delete restrict`).
- [ ] RLS: select = `has_permission('spareparts','view')`, insert/update = `manage`, delete = `delete`; grant authenticated, revoke anon.
- [ ] `notify pgrst, 'reload schema'`; bungkus `begin; ... commit;`.

### Task 2: Schema, helper, dan pesan error

**Files:**
- Modify: `lib/supabase/schemas.ts`
- Modify: `lib/supabase/schemas.test.ts`
- Modify: `lib/supabase/http.ts`
- Modify: `lib/supabase/http.test.ts`
- Modify: `lib/admin/sparepart-categories.ts` + `.test.ts`

- [ ] `sparepartCreateSchema.category` wajib (`trim().min(1, ...)` max 80); `sparepartUpdateSchema` tetap partial sehingga kategori tidak boleh null/kosong bila dikirim.
- [ ] Tambah `sparepartCategoryCreateSchema` (`name`, `code` 2–6 huruf, auto uppercase) dan `sparepartCategoryUpdateSchema = create.partial()`.
- [ ] `nextSparepartSkuQuerySchema` menerima `code` opsional.
- [ ] Sederhanakan `sparepart-categories.ts` menjadi `FALLBACK_CATEGORY_CODE` + `normalizeCategoryCode` (fallback LAIN).
- [ ] Tambah `CONSTRAINT_RULES` untuk constraint kategori (`sparepart_categories_name_unique`, `_code_unique`, `_code_format`, `_name_length`, `spareparts_category_fkey`).
- [ ] Test: kategori wajib, kategori kosong ditolak, schema kategori valid/invalid, normalize kode, mapping error constraint.

### Task 3: API CRUD kategori

**Files:**
- Create: `app/api/admin/spareparts/categories/route.ts` (POST)
- Create: `app/api/admin/spareparts/categories/[id]/route.ts` (PATCH, DELETE)

- [ ] POST tambah kategori; permission `spareparts.manage`.
- [ ] PATCH edit nama/kode; permission `spareparts.manage`; tolak payload kosong; 404 jika tidak ada.
- [ ] DELETE hapus; permission `spareparts.delete`; 404 jika tidak ada; tolak 409 jika kategori terakhir atau masih dipakai sparepart (hitung dulu, fallback FK error tetap terpetakan).
- [ ] Semua respons memakai `jsonOk`/`jsonError`/`dbErrorResponse`.

### Task 4: Sesuaikan API sparepart & next-sku

**Files:**
- Modify: `app/api/admin/spareparts/route.ts`
- Modify: `app/api/admin/spareparts/next-sku/route.ts`

- [ ] `POST /spareparts`: payload kategori wajib dari Zod; jika SKU kosong, ambil `code` dari `sparepart_categories` berdasarkan nama kategori (404/422 jika kategori tidak ada), lalu panggil `reserve_sparepart_sku`.
- [ ] `GET next-sku`: baca query `code`, pakai `normalizeCategoryCode`, panggil RPC; fallback `LAIN` bila kosong/invalid.

### Task 5: UI form kategori wajib + panel kelola kategori

**Files:**
- Modify: `lib/admin/types.ts` (tipe `SparepartCategory`)
- Modify: `app/admin/(dashboard)/sparepart/page.tsx` (fetch `sparepart_categories`, pass prop)
- Create: `app/admin/(dashboard)/sparepart/sparepart-category-manager.tsx`
- Modify: `app/admin/(dashboard)/sparepart/sparepart-manager.tsx`

- [ ] Halaman fetch kategori urut nama; `Sparepart.category` tetap string (tidak null).
- [ ] Form sparepart: `<select name="category" required>` dari prop kategori (opsi menampilkan `Nama (KODE)`), placeholder "Pilih kategori", hapus datalist, label "Kategori"; payload mengirim `category` string; `openCreate` prefill SKU `LAIN`; ganti kategori → `loadAutoSku(code)` realtime; SKU manual tidak ditimpa; edit tidak mengubah SKU.
- [ ] Tombol "Kelola kategori" (canManage) menampilkan `SparepartCategoryManager`: form tambah nama+kode, daftar kategori, edit inline (PATCH), hapus via `ConfirmDialog` (DELETE), error/toast, `router.refresh()` setelah sukses.
- [ ] Aksesibilitas: label Field, tombol keyboard, `role="alert"` untuk error, dialog konfirmasi yang ada.

### Task 6: Verifikasi

- [ ] `npm test` — semua test lulus.
- [ ] `npx tsc --noEmit` — bersih.
- [ ] `npx eslint .` — bersih.
- [ ] `npm run build` — exit 0.
- [ ] Cek migrasi `045` siap dijalankan user (tidak diubah/dijalankan otomatis bila CLI/DB tidak tersedia); ingatkan restart dev server setelah perubahan.
