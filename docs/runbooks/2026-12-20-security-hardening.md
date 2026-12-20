# Runbook deploy perbaikan keamanan (2026-12-20)

Menutup enam kandidat temuan scan keamanan: guard kolom teknisi (allowlist),
scope RLS invoice/pembayaran teknisi, insert `audit_logs` khusus staf aktif,
wajib nomor HP pada cek garansi publik, regresi `getClientIp` Vercel, dan
perbandingan secret Telegram konstan-waktu + rate limit `/claim`.

## 1. Urutan deploy

Jalankan migrasi lebih dulu, baru deploy kode aplikasi:

1. `supabase/migrations/041_order_field_allowlist.sql`
2. `supabase/migrations/042_invoice_technician_scope.sql`
3. `supabase/migrations/043_audit_logs_active_staff.sql`
4. Deploy aplikasi (perubahan route `/api/public/warranty`,
   `components/warranty-checker.tsx`, `app/api/telegram/webhook/route.ts`).

## 2. Verifikasi otomatis sebelum deploy

```bash
npm test
npx tsc --noEmit
npx eslint .
npm run build
```

Keempatnya harus bersih. `npx tsc --noEmit` membutuhkan tipe route Next;
jalankan `npx next typegen` lebih dulu bila `.next/types` belum ada.

## 3. Smoke check manual setelah deploy

1. **Guard kolom teknisi** — sebagai teknisi yang ditugaskan, update langsung
   `service_orders.device_password` lewat PostgREST/SQL harus ditolak
   (`ORDER_FIELD_FORBIDDEN`); update `diagnosis` diterima; RPC
   `change_order_status` (mis. ke `dikerjakan`) diterima.
2. **Scope invoice/pembayaran** — admin/owner/kasir tetap melihat semua
   invoice; teknisi yang diberi izin `invoices:view` hanya melihat invoice,
   item, dan pembayaran dari order yang ditugaskan kepadanya.
3. **Audit log** — insert `audit_logs` oleh user dengan profil
   `is_active = false` ditolak; oleh staf aktif berhasil.
4. **Cek garansi publik** — `POST /api/public/warranty` tanpa nomor HP
   menghasilkan 422; nomor HP salah menghasilkan 404 dengan pesan sama seperti
   tiket tidak ditemukan:
   `"Data garansi tidak ditemukan. Periksa nomor tiket dan nomor WhatsApp."`
   Form `/cek-status` meminta nomor tiket dan nomor WhatsApp terdaftar.
5. **Telegram `/claim`** — lebih dari 5 percobaan `/claim` dalam 15 menit dari
   Telegram ID yang sama dibalas pesan batas, bukan lagi diproses.
6. **`getClientIp`** — catatan keamanan: perilaku ini hanya aman selama
   deploy di Vercel (header `x-forwarded-for` ditimpa platform). Bila hosting
   pindah ke VPS/Cloudflare, tinjau ulang `lib/supabase/http.ts` dan
   `lib/supabase/http.test.ts`.
