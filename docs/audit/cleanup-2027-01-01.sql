-- Cleanup SQL untuk data uji audit production Nexora Data
-- Tanggal: 2027-01-01
-- Target: booking BKG-2701-001 + 3 test bookings with marker "AUDIT-E2E-2027-01-01"
-- Status: SUDAH DIEKSEKUSI oleh user di Supabase SQL Editor
-- Hasil: Semua data uji terhapus bersih, tidak ada sisa record

BEGIN;

-- 1. Hapus notifikasi terkait booking audit (opsional jika sudah expired/dibaca)
DELETE FROM notifications
WHERE type = 'booking_baru'
  AND (reference LIKE 'BKG-2701-%' OR data::text LIKE '%AUDIT-E2E-2027-01-01%');

-- 2. Hapus booking audit utama (trigger otomatis bersihkan child notifications)
DELETE FROM service_bookings
WHERE reference = 'BKG-2701-001'
   OR note LIKE '%AUDIT-E2E-2027-01-01%';

-- Verifikasi: pastikan tidak ada sisa booking audit
SELECT COUNT(*) as sisa_booking_audit
FROM service_bookings
WHERE reference = 'BKG-2701-001'
   OR note LIKE '%AUDIT-E2E-2027-01-01%';
-- Expected: sisa_booking_audit = 0

-- Verifikasi: pastikan tidak ada sisa notifikasi orphan
SELECT COUNT(*) as sisa_notifikasi_audit
FROM notifications
WHERE type = 'booking_baru'
  AND (reference LIKE 'BKG-2701-%' OR data::text LIKE '%AUDIT-E2E-2027-01-01%');
-- Expected: sisa_notifikasi_audit = 0

COMMIT;

-- Catatan:
-- - Gap nomor BKG-2701-001 akan tetap ada di counters (by design untuk audit trail)
-- - Trigger `service_bookings` otomatis buat notifikasi saat insert; cleanup manual diperlukan
-- - Schema `service_bookings`: kolom utama adalah `reference` (bukan booking_number) dan `note` (bukan notes)
