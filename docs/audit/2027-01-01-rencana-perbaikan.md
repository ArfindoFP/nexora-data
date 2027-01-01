# Rencana Perbaikan — Temuan Audit E2E Nexora Data

**Tanggal:** 2027-01-01  
**Status:** Draft, belum dieksekusi  
**Temuan Total:** 4 (1 Sedang, 2 Rendah, 1 Info)  

---

## Prioritas Perbaikan

| ID | Severity | Effort | Impact | Prioritas |
|----|----------|--------|--------|-----------|
| DEP-001 | Sedang | Rendah | Sedang | **P1** |
| SEC-001 | Info | Sedang | Rendah | **P2** |
| SEC-002 | Rendah | Tinggi | Rendah | **P3** |
| UI-001 | Rendah | Sedang | Rendah | **P3** |

---

## DEP-001: Fix npm audit 5 kerentanan dependencies (P1)

### Langkah Perbaikan

1. **Jalankan `npm audit fix`**
   ```bash
   npm audit fix
   ```
   Expected: update indirect dependencies ke versi aman.

2. **Review breaking changes**
   - Cek `package-lock.json` diff untuk package yang diupdate
   - Cari breaking changes di CHANGELOG dependencies yang berubah major version

3. **Verifikasi quality gates**
   ```bash
   npm test
   npx next typegen
   npx tsc --noEmit
   npx eslint .
   npm run build
   npm audit
   ```
   Expected: semua pass, `npm audit` report 0 vulnerabilities.

4. **Test build lokal**
   ```bash
   npm run start
   ```
   Manual smoke test: beranda, layanan, booking, cek-status, admin login/dashboard.

5. **Commit & deploy staging**
   ```bash
   git add package.json package-lock.json
   git commit -m "fix(deps): resolve 5 npm audit vulnerabilities (DEP-001)"
   git push origin main
   ```
   Test di staging, lalu promote ke production.

### Alternatif (Jika `npm audit fix` Gagal)

Jika ada conflict atau breaking changes tidak bisa dihandle otomatis:
- Manual update dependency yang problematic di `package.json`
- Atau tambahkan `overrides` di `package.json` untuk force versi aman indirect dependency
- Contoh:
  ```json
  "overrides": {
    "cross-spawn": "^7.1.1",
    "js-yaml": "^4.3.3"
  }
  ```

### Kriteria Selesai
- [ ] `npm audit` report 0 vulnerabilities (atau hanya informational)
- [ ] Semua quality gates pass
- [ ] Build lokal jalan tanpa error
- [ ] Staging deployment OK, no regression

---

## SEC-001: Tambahkan Content-Security-Policy header (P2)

### Langkah Perbaikan

1. **Edit `next.config.ts`**
   Tambahkan CSP header di `async headers()`:
   ```typescript
   {
     key: 'Content-Security-Policy',
     value: [
       "default-src 'self'",
       "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com",
       "style-src 'self' 'unsafe-inline'",
       "img-src 'self' data: https://*.supabase.co https://*.googleusercontent.com",
       "connect-src 'self' https://*.supabase.co https://www.google-analytics.com",
       "font-src 'self' data:",
       "frame-ancestors 'self'",
       "base-uri 'self'",
       "form-action 'self'",
     ].join('; '),
   }
   ```

2. **Test di staging dulu**
   - Deploy ke staging environment
   - Buka browser DevTools Console
   - Navigate semua halaman publik + admin
   - Cek ada CSP violation atau tidak (error `Refused to ...`)
   - Test GA tracking, Supabase Auth, Google Sign-In, foto dari bucket

3. **Iterasi CSP policy jika ada violation**
   - Tambahkan domain yang legitimate ke whitelist
   - Atau ganti `'unsafe-inline'` dengan nonce-based CSP (effort tinggi)

4. **Verifikasi CSP aktif**
   ```bash
   curl -I https://staging.nexora-data.com
   ```
   Cek header `Content-Security-Policy` ada.

5. **Deploy production**
   ```bash
   git add next.config.ts
   git commit -m "feat(security): add Content-Security-Policy header (SEC-001)"
   git push origin main
   ```

### Catatan
- `'unsafe-inline'` & `'unsafe-eval'` dibutuhkan Next.js runtime & GA
- Jika mau lebih ketat: pakai nonce CSP (`<script nonce={nonce}>`) tapi butuh perubahan banyak file
- CSP adalah defense-in-depth; React protection sudah cukup untuk MVP

### Kriteria Selesai
- [ ] Header CSP muncul di response staging & production
- [ ] Tidak ada CSP violation di browser console semua halaman
- [ ] GA tracking, Supabase, Google Sign-In tetap jalan
- [ ] Screenshot/foto dari bucket Supabase & Google avatar load OK

---

## SEC-002: Monitor/mitigasi ticket enumeration (P3)

### Pilihan Perbaikan

#### Opsi 1: Monitoring (Short-term, effort rendah)
1. **Buat SQL query monitor pattern enumerate**
   ```sql
   SELECT ip, COUNT(DISTINCT identifier) AS ticket_count, MAX(attempts_used) AS max_attempts
   FROM rate_limits
   WHERE endpoint = '/api/public/service-status' 
     AND window_start > NOW() - INTERVAL '1 hour'
   GROUP BY ip
   HAVING COUNT(DISTINCT identifier) > 20
   ORDER BY ticket_count DESC;
   ```

2. **Setup alert**
   - Jalankan query via Supabase cron (migrasi baru atau scheduled function)
   - Jika ada IP dengan >20 distinct tickets/hour, kirim notifikasi Telegram ke owner
   - Atau log ke `audit_logs` dengan flag `high_priority`

3. **Respons manual saat alert**
   - Review IP yang enumerate
   - Jika suspicious: ban IP di Vercel Firewall atau Supabase RLS temporary block

**Effort:** Rendah (1 migrasi + 1 scheduled function)  
**Impact:** Rendah (deteksi saja, belum prevent)  

#### Opsi 2: Phone Verification (Medium-term, effort sedang)
1. **Ubah public tracking endpoint**
   - Tambahkan field `phone` wajib ke query params: `?ticket=XXX&phone=0812XXX`
   - Validasi phone match `service_orders.customer.phone` via join atau subquery
   - Rate limit per phone, bukan hanya per ticket

2. **Update UI `/cek-status`**
   - Form input phone + ticket number
   - Validasi format phone (Indonesia prefix)

**Effort:** Sedang (1-2 hari dev + test)  
**Impact:** Sedang (enumerate jadi sangat sulit; butuh phone valid per ticket)  

#### Opsi 3: UUID Ticket (Long-term, effort tinggi)
1. **Ganti format tiket**
   - Dari `NXD-YYMM-XXX-YYYY` ke `NXD-<UUID>`
   - Contoh: `NXD-a3f8c2e1-4b7d-9e0a-c5f6-d8a1b2c3e4f5`
   - Enumeration impossible (128-bit UUID = 2^128 kombinasi)

2. **Migrasi data lama**
   - Generate UUID untuk order existing
   - Keep old format di `service_orders.legacy_ticket_number` untuk backward compat

3. **Update UI & print nota**
   - QR code tetap bisa pakai UUID (lebih panjang tapi tetap scannable)

**Effort:** Tinggi (breaking change, migrasi data, update nota/invoice template)  
**Impact:** Tinggi (enumeration impossible, tapi customer-friendliness turun — UUID kurang memorable)  

### Rekomendasi
**Opsi 1 (monitoring) untuk short-term**, lalu decide Opsi 2 atau 3 berdasarkan:
- Jika ada serangan enumerate real: prioritas Opsi 2
- Jika tidak ada serangan dalam 6 bulan: keep as-is (suffix random + rate limit sudah cukup)

### Kriteria Selesai (Opsi 1)
- [ ] SQL query monitor enumerate buat & tested
- [ ] Scheduled function/cron setup untuk jalankan query 1x/jam
- [ ] Alert ke Telegram owner jika threshold >20 distinct tickets/IP/hour
- [ ] Dokumentasi response playbook untuk owner

---

## UI-001: Implementasi halaman `/testimoni` publik (P3)

### Pilihan Perbaikan

#### Opsi A: Implementasi Page Testimonial Publik
1. **Buat `app/testimoni/page.tsx`**
   ```typescript
   import { PageHeader } from "@/components/page-header";
   import { TestimonialCard } from "@/components/testimonial-card";
   import { createSupabaseServerClient } from "@/lib/supabase/server";

   export const metadata = { title: "Testimoni Pelanggan" };

   export default async function TestimoniPage() {
     const supabase = await createSupabaseServerClient();
     const { data } = await supabase
       .from("testimonials")
       .select("*")
       .eq("status", "disetujui")
       .eq("featured", true)
       .order("created_at", { ascending: false })
       .limit(12);

     return (
       <>
         <PageHeader
           title="Testimoni Pelanggan"
           description="Apa kata pelanggan kami yang puas dengan layanan servis kami."
         />
         <section className="mx-auto max-w-7xl px-6 py-12">
           <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
             {data?.map((t) => <TestimonialCard key={t.id} testimonial={t} />)}
           </div>
         </section>
       </>
     );
   }
   ```

2. **Buat `components/testimonial-card.tsx`**
   - Card layout: avatar, nama, device, rating stars, text testimonial
   - Semantic: `<figure>` + `<blockquote>` + `<figcaption>`

3. **Update navigation** (opsional)
   - Tambahkan link `/testimoni` ke footer atau nav menu jika memang ingin promosi

**Effort:** Sedang (1 hari dev + design)  
**Impact:** Rendah (showcase testimonial, tapi bukan blocker produksi)  

#### Opsi B: Embed Testimonial di Homepage
1. **Buat `components/testimonial-section.tsx`**
   - Ambil 3 featured testimonials dari DB
   - Carousel atau grid layout

2. **Add section ke `app/page.tsx`**
   - Taruh setelah hero atau sebelum CTA section

**Effort:** Sedang (1 hari)  
**Impact:** Sama dengan Opsi A, tapi tidak butuh dedicated page  

#### Opsi C: No Action (Design Decision)
Jika testimonial memang admin-only (tidak ada rencana showcase publik):
- Catat sebagai design decision di docs
- Tidak perlu implementasi page

### Rekomendasi
**Opsi B (embed di homepage)** paling efisien untuk MVP; Opsi A jika ingin dedicated testimonial page untuk SEO.

### Kriteria Selesai (Opsi B)
- [ ] Testimonial section component buat dengan 3 featured testimonials
- [ ] Add section ke homepage
- [ ] Screenshot homepage dengan testimonial section
- [ ] Testimonial public API `/api/public/testimonials` POST tetap jalan

---

## Keputusan Yang Butuh Konfirmasi Client

1. **DEP-001:** Langsung jalankan `npm audit fix` atau tunggu approval client?
   - Rekomendasi: **Jalankan langsung** (dependencies fix adalah maintenance rutin, tidak ada breaking change expected)

2. **SEC-001 (CSP):** Prioritas deploy sekarang atau defer?
   - Rekomendasi: **P2 (deploy dalam 1-2 minggu)** — defense-in-depth tapi tidak urgent

3. **SEC-002 (ticket enumerate):** Opsi 1 (monitoring), 2 (phone), atau 3 (UUID)?
   - Rekomendasi: **Opsi 1 dulu**, lalu review dalam 3-6 bulan berdasarkan serangan real atau tidak

4. **UI-001 (testimoni):** Opsi A (dedicated page), B (embed homepage), atau C (no action)?
   - Rekomendasi: **Opsi B jika ada 3+ testimonial approved**, atau **Opsi C** jika testimonial jarang

---

## Timeline Estimasi (Jika Semua Perbaikan Dieksekusi)

| Temuan | Effort | Estimasi | Dependencies |
|--------|--------|----------|--------------|
| DEP-001 | Rendah | 1-2 jam | None |
| SEC-001 | Sedang | 3-4 jam + test 1 hari staging | None |
| SEC-002 (Opsi 1) | Rendah | 2-3 jam | DEP-001 selesai (agar migrasi di codebase clean) |
| UI-001 (Opsi B) | Sedang | 4-6 jam | None |

**Total effort minimal:** 1 hari kerja (DEP-001 + SEC-002 monitoring)  
**Total effort penuh:** 2-3 hari kerja (semua perbaikan)  

---

**Next Steps:**
1. Review rencana ini dengan client/tim
2. Dapatkan approval prioritas & opsi yang dipilih
3. Breakdown jadi task Jira/Trello per temuan
4. Assign developer & set sprint target
5. Execute, verify, deploy ke staging → production

**Prepared by:** Audit Agent (ponytail mode)  
**Status:** Draft — menunggu approval client untuk eksekusi
