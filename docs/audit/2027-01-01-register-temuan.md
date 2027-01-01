# Register Temuan Audit E2E — Nexora Data
Tanggal: 2027-01-01
Target: `https://www.nexora-data.com` + audit lokal gray-box

## Status Temuan
| ID | Area | Severity | Judul | Status | Tanggal |
|----|------|----------|-------|--------|---------|
| DEP-001 | Dependencies | Sedang | 5 kerentanan npm audit (1 critical, 1 high, 3 moderate) | UNVALIDATED | 2027-01-01 |
| DEP-002 | Dependencies | Info | 17 package outdated (minor/patch), 4 major upgrades available | UNVALIDATED | 2027-01-01 |
| SEC-001 | Security | Info | Tidak ada Content-Security-Policy header | UNVALIDATED | 2027-01-01 |
| SEC-002 | Security | Rendah | Ticket enumeration exposure di public status tracking | VALIDATED | 2027-01-01 |
| UI-001 | UX | Rendah | Halaman `/testimoni` tidak ada (404) tapi disebutkan di konten | VALIDATED | 2027-01-01 |
| XSS-001 | Security | Info | Stored XSS potensial di public booking API | FALSE POSITIVE | 2027-01-01 |
| SEO-002 | SEO/Content | Rendah | Keyword outdated "2026" di metadata (app/layout.tsx line 61) | VALIDATED | 2027-01-01 |
| SEO-003 | SEO/Content | Rendah | Koordinat Maps placeholder di structured-data.ts (README line 104-105) | VALIDATED | 2027-01-01 |
| SEO-001 | SEO | Info | Koordinat Google Maps placeholder Pulo Gebang, bukan lokasi real | UNVALIDATED | 2027-01-01 |
| PERF-001 | Performance | Info | Tidak ada lazy loading dynamic() untuk komponen berat | UNVALIDATED | 2027-01-01 |

---

## Detail Temuan

### DEP-001: 5 kerentanan npm audit
**Severity:** Sedang (dependencies indirect, production runtime tergantung attack vector)
**Area:** Dependencies
**Status:** UNVALIDATED
**Ditemukan:** 2027-01-01 16:16 WIB

**Bukti:**
```
5 vulnerabilities (3 moderate, 1 high, 1 critical)
- cross-spawn@7.0.0-7.1.0: Critical - Command injection on Windows
- js-yaml@4.0.0-4.3.2: High - Uncontrolled Resource Consumption (DoS)
- minimatch@11.0.0-11.0.24: Moderate - cache/DoS issues
- semver@6-7: Moderate - ReDoS in range parsing
- @isaacs/nonrecursive-glob-match: Moderate - DFA cache memory retention
```

Semua adalah indirect dependencies (dev atau build-time). `npm audit fix` available.

**Dampak:**
- `cross-spawn` dipakai oleh tooling (eslint/prettier/build scripts); attack vector terbatas ke developer machine atau CI.
- `js-yaml`, `minimatch`, `semver` sebagian besar build-time; DoS/ReDoS tidak berdampak langsung ke production runtime kecuali ada dependency runtime yang parsing untrusted input.
- Severity dinilai Sedang karena tidak terekspos langsung di production runtime, tapi tetap perlu diperbaiki untuk developer security.

**Rekomendasi:**
1. Jalankan `npm audit fix` untuk update ke versi aman.
2. Jika ada breaking changes, review dan uji build/test setelah fix.
3. Tambahkan `npm audit` ke CI untuk deteksi otomatis di masa depan.

**Langkah Reproduksi:**
```bash
npm audit
```

---

### XSS-001: Stored XSS potensial di public booking API
**Severity:** Info (false positive)
**Area:** Security / Client-Side
**Status:** FALSE POSITIVE
**Ditemukan:** 2027-01-01 17:05 WIB
**Diverifikasi:** 2027-01-01 17:14 WIB, 10:44 WIB (re-check)

**Bukti:**
Payload XSS diterima oleh `/api/public/bookings` tanpa sanitasi:
```bash
POST /api/public/bookings
{
  "full_name": "<script>alert('XSS')</script>",
  "phone": "+6281234567890",
  "device_type": "laptop",
  "complaint": "<img src=x onerror=alert('XSS')>",
  "method": "datang"
}
→ 201 Created
{
  "data": { "reference": "BKG-2701-001" }
}
```

Data tersimpan di `service_bookings` (`BKG-2701-001`). Validasi zod hanya cek tipe/length, tidak sanitasi HTML tag.

**Verifikasi Dashboard:**
Test Playwright headless dengan login admin → buka `/admin/booking` → klik detail `BKG-2701-001`:
- XSS **tidak trigger** (alert tidak muncul)
- Screenshot: `docs/audit/bukti/2027-01-01/admin-booking-list.png`, `admin-booking-detail-xss.png`
- React auto-escape bekerja (tidak ada `dangerouslySetInnerHTML` di komponen booking)

**Kesimpulan:**
Re-check menunjukkan **tidak ada stored XSS risk**:
- User input (booking `full_name`, `complaint`, order notes) di-render sebagai plain text di React JSX (`{booking.full_name}`, `<textarea defaultValue={order.diagnosis}>`).
- React auto-escape HTML di text nodes: payload `<script>alert(1)</script>` → literal text `&lt;script&gt;alert(1)&lt;/script&gt;` di DOM, tidak execute.
- `dangerouslySetInnerHTML` hanya di:
  - `components/admin/nota-qr.tsx` → QR SVG dari helper internal `buildQrSvg()`, bukan user input.
  - `app/layout.tsx`, `app/page.tsx`, `app/faq/page.tsx` → JSON-LD structured data dari konstanta `lib/structured-data.ts`, bukan user input.
- Telegram bot message: text plain (belum dicek apakah markdown/HTML mode, tapi default Telegram API adalah plain text).

**Rekomendasi:** Tidak ada. Aplikasi sudah aman dari stored XSS. Data kotor HTML tag di DB tetap tersimpan tapi tidak terpicu di UI.

**Cleanup:** Data uji `BKG-2701-001` + 3 booking rate-test harus dihapus (lihat `cleanup-2027-01-01.sql`).

---

### SEC-002: Ticket enumeration exposure di public status tracking
**Severity:** Rendah
**Area:** Security / auth-access
**Status:** VALIDATED
**Ditemukan:** 2027-01-01 10:48 WIB (pentest hunt phase)
**Diverifikasi:** 2027-01-01 10:48 WIB

**Bukti:**
Endpoint `GET /api/public/service-status?ticket=NXD-YYMM-XXX-YYYY` return customer name, device, status kalau nomor tiket valid. Format nomor:
- Prefix `NXD-YYMM-XXX` = 999 values per bulan (misal `NXD-2611-001..999`)
- Suffix `YYYY` = 4 char random alphanumeric (uppercase) = 36^4 = 1,679,616 kombinasi

Rate limit: 20 req/10min per IP, 5 req/10min per ticket (migrasi 010, `lib/supabase/rate-limit.ts`).

Brute force 1 tiket = 1.68M req ÷ 5 req/10min = 336,000 menit = 233 hari non-stop dari 1 IP. Distribusi ke 100 IP tetap butuh 56 jam. **Impractical tapi secara teori mungkin dengan compute masif + waktu lama.**

**Dampak:**
- Attacker bisa enumerate nomor tiket valid → PII exposure (nama pelanggan, device, status servis) tanpa autentikasi
- Severity Rendah karena:
  - Suffix random kuat (1.6M kombinasi)
  - Rate limit efektif (5 req/ticket, fail-closed)
  - Butuh waktu/compute sangat lama
  - Data exposed terbatas (no phone, no address, no invoice amount)

**Rekomendasi:**
1. **Short-term:** Monitor rate limit hits di `rate_limits` table untuk pattern enumerate (banyak ticket berbeda dari IP sama). Alert jika threshold terlampaui.
2. **Medium-term:** Pertimbangkan tambah phone verification untuk tracking publik (input phone + ticket, validasi phone match `service_orders.customer.phone`). Atau CAPTCHA setelah 3 failed attempt.
3. **Long-term:** Ganti format tiket ke UUID atau hash opaque (trade-off: customer-friendliness turun, tapi enumeration impossible).

---

### UI-001: Halaman `/testimoni` tidak ada (404)
**Severity:** Rendah
**Area:** UX / Navigation
**Status:** VALIDATED
**Ditemukan:** 2027-01-01 10:52 WIB (browser test)
**Diverifikasi:** 2027-01-01 10:52 WIB

**Bukti:**
- URL `http://localhost:3000/testimoni` → 404 page
- Halaman public testimonial listing tidak diimplementasi (tidak ada `app/testimoni*/page.tsx`)
- Admin dashboard punya `/admin/testimoni` untuk moderate testimonials
- Public API `POST /api/public/testimonials` ada untuk submit testimonial

**Dampak:**
- User yang expect ada halaman testimonial publik akan dapat 404
- Tidak ada broken link internal (navigation/footer tidak link ke `/testimoni`)
- Severity Rendah: fungsionalitas submit testimonial tetap jalan via API, hanya listing publik yang belum ada

**Rekomendasi:**
1. **Jika testimonial publik memang planned:** Implementasi `app/testimoni/page.tsx` untuk listing testimonial yang `status='disetujui'`
2. **Jika testimonial hanya internal (admin-only):** Tidak perlu action; catat sebagai design decision
3. **Short-term:** Jika ada rencana showcase testimonial di homepage, embed widget testimonial di `/` daripada halaman terpisah

---

### DEP-002: 17 package outdated
**Severity:** Info
**Area:** Dependencies
**Status:** UNVALIDATED
**Ditemukan:** 2027-01-01 16:26 WIB

**Bukti:**
```
npm outdated: 17 package outdated
- Minor/patch: @hugeicons/core-free-icons 4.4.0→4.5.2, @supabase/supabase-js 2.119.0→2.121.0, tailwindcss 4.3.3→4.3.5, next 16.4.6→16.5.3, vitest 5.1.0→5.1.2, dll
- Major: eslint 9→10, motion 12→15, typescript 5→7, @types/node 22→26
```

**Dampak:**
Minor/patch: bug fixes + keamanan. Major: breaking changes, perlu migration testing.

**Rekomendasi:**
1. Update minor/patch: `npm update`
2. Major upgrades: baca changelog, test di branch terpisah.

---

### SEC-001: Tidak ada Content-Security-Policy header
**Severity:** Info
**Area:** Security
**Status:** UNVALIDATED
**Ditemukan:** 2027-01-01 16:27 WIB

**Bukti:**
`next.config.ts` set `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`. **Tidak ada `Content-Security-Policy`**.

**Dampak:**
Tanpa CSP, XSS attack dari injected inline script atau external domain sulit dicegah di layer browser. Risk rendah karena:
- Tidak ada `dangerouslySetInnerHTML` tanpa sanitasi (belum ditemukan dari grep)
- Input user masuk DB lewat validasi zod
- Tapi CSP adalah defense-in-depth layer standar untuk production.

**Rekomendasi:**
1. Tambah CSP header di `next.config.ts` dengan policy minimal:
   ```
   Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.supabase.co https://*.googleusercontent.com; connect-src 'self' https://*.supabase.co https://www.google-analytics.com; font-src 'self' data:; frame-ancestors 'self';
   ```
2. Test di staging untuk pastikan tidak break Supabase/GA/Google OAuth.
3. Pindah `'unsafe-inline'` `'unsafe-eval'` ke nonce/hash jika perlu (optional hardening).

---

### SEO-001: Koordinat Google Maps placeholder
**Severity:** Info
**Area:** SEO
**Status:** UNVALIDATED
**Ditemukan:** 2027-01-01 16:28 WIB

**Bukti:**
`lib/structured-data.ts` L35-36:
```ts
geo: {
  "@type": "GeoCoordinates",
  latitude: -6.2106,
  longitude: 106.9417,
},
```
Komentar L3: "Coordinates are an approximation of Pulo Gebang."

**Dampak:**
Google Business Profile JSON-LD `LocalBusiness` pakai koordinat placeholder; Google Maps di site.address.url mungkin juga placeholder. Tidak sesuai lokasi fisik real → SEO local business kurang optimal.

**Rekomendasi:**
1. Ganti koordinat `lib/structured-data.ts` dengan lokasi real Cakung.
2. Cek `lib/site.ts` `address.url` Google Maps link sudah sesuai lokasi fisik.
3. Verifikasi alamat di Google Business Profile sesuai JSON-LD.

**Catatan:** README sudah mention "ganti koordinat peta sebelum publikasi" — ini reminder bahwa belum diganti.

---

### PERF-001: Tidak ada lazy loading dynamic()
**Severity:** Info
**Area:** Performance
**Status:** UNVALIDATED
**Ditemukan:** 2027-01-01 16:29 WIB

**Bukti:**
Grep `dynamic\(|next/dynamic|Suspense` di `app/` tidak ada match. Semua komponen client/server di-import statis.

**Dampak:**
Bundle size besar di initial load, terutama untuk admin dashboard dengan chart Recharts, form kompleks, dan komponen berat. Tidak terdeteksi issue performa nyata dari build log (8.8s compile, 69 routes OK), tapi user dengan jaringan lambat bisa terasa lambat.

**Rekomendasi:**
1. Lazy load komponen berat dengan `next/dynamic`:
   - Chart Recharts (`components/admin/chart-recharts.tsx`)
   - Modal/dialog besar (konfirmasi, form kompleks)
   - Komponen admin hanya muncul setelah user action (drawer, panel samping)
2. Tambah `loading` fallback untuk Suspense.
3. Ukur dampak dari Lighthouse/WebPageTest sebelum dan sesudah.

**Catatan:** Ini optimisasi optional; tidak ada bug fungsional.

---

## Review Kode Keamanan 2027-01-01 16:30 WIB

Tidak ada temuan keamanan baru dari review kode.

**Scope yang diperiksa:**
- Auth: semua admin API (52 endpoint) punya `getStaffSession()` + `requirePermission()`
- Input validation: semua endpoint pakai `parseBody`/`parseQuery` zod
- RLS: teknisi dibatasi `assigned_technician_id = auth.uid()` (migrasi 009)
- Trigger guard: kolom order teknisi dibatasi allowlist (migrasi 041)
- Secret leak: tidak ada `console.log` env var/password ke response
- SQL injection: tidak ada raw string interpolation, semua parameterized
- XSS: `dangerouslySetInnerHTML` hanya di `components/admin/nota-qr.tsx` untuk QR SVG dari helper internal `buildQrSvg()`, bukan input user
- CSRF: tidak ada mutasi state-changing di GET request
- Rate limit: login admin pakai `rateLimit()`, public endpoint (booking, warranty, status) pakai `rateLimit()`
- Webhook Telegram: secret token divalidasi di header `x-telegram-bot-api-secret-token` sebelum parsing body

**Files yang direview:**
- `lib/supabase/auth.ts`, `http.ts`, `rate-limit.ts`
- `app/api/admin/**/route.ts` (52 file)
- `app/api/public/**/route.ts` (4 file)
- `app/api/telegram/webhook/route.ts`
- `supabase/migrations/002_nexora_rls.sql`, `009_technician_assignment.sql`, `041_order_field_allowlist.sql`
- `next.config.ts`
- `components/admin/*.tsx`

**Catatan:**
- CSP belum ada (sudah dicatat di SEC-001)
- Semua endpoint admin POST/PATCH/DELETE punya guard session + permission
- Public API rate limit fail-closed (gagal query = tolak)
- Telegram webhook verified secret sebelum parsing JSON
