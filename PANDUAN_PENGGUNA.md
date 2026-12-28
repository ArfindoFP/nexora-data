# Panduan Pengguna Nexora Data

Panduan untuk **Pelanggan**, **Admin**, dan **Teknisi**.  
Bahasa mudah dipahami, disusun berdasarkan role pengguna.

---

## 1. Pelanggan (Customer)

### 1.1 Masuk ke Situs

1. Buka https://nexora.id (atau link yang diberikan).
2. Klik **Login** di pojok kanan atas.
3. Masukkan **Email** atau **Nomor WhatsApp** dan **Password**.
4. Klik **Masuk**.

### 1.2 Ajukan Booking Layanan

1. Pada halaman utama, pilih **Booking**.
2. Pilih **Jenis Peralatan** (HP, Laptop, PC, atau Printer).
3. Pilih **Masalah** (misalnya tidak nyala, error, kebocoran).
4. Klik **Ajukan Booking**.
5. Sistem otomatis membuat **Tiket** dan kirim QR code ke email/WhatsApp.

### 1.3 Cek Status Tiket

1. Buka **Cek Status** di menu utama.
2. Masukkan **Nomor Tiket** atau scan **QR Code** pada tiket.
3. Lihat status: **Menunggu**, **Sedang Diproses**, **Selesai**.

### 1.4 Kirim Foto / Dokumentasi

1. Di halaman Cek Status, klik **Kirim Foto**.
2. Pilih foto (JPG, PNG, WebP maksimal 5 MB).
3. Klik **Kirim**.
4. Foto akan diunggah ke server dan terlihat di dashboard admin.

### 1.5 Bayar & Selesaikan

1. Setelah perbaikan selesai, admin akan kirim **Konfirmasi Selesai** lewat WhatsApp.
2. Bayar sesuai estimasi lewat **Tunai**, **Transfer Bank**, atau **QRIS**.
3. Simpan bukti pembayaran.

### 1.6 Ulasan & Testimoni

1. Buka **Testimoni** di menu utama.
2. Isi rating (bintang) dan catatan singkat.
3. Klik **Kirim**.

---

## 2. Admin (Owner / Manajer)

### 2.1 Masuk ke Dashboard Admin

1. Buka https://nexora.id/admin (atau link khusus admin).
2. Masuk dengan **Email** dan **Password** admin.

### 2.2 Navigasi Utama

| Menu | Fungsi |
|------|--------|
| Home | Ringkasan umum |
| Order | Lihat semua order (tiket menjadi order) |
| Pelanggan | Kelola data pelanggan |
| Booking | Kelola booking, konversi ke order |
| Tarif | Buat / ubah tarif layanan |
| Konten | Kelola hero, layanan, dan galeri (teks + foto) |
| Laporan | Laporan keuangan, KPI teknisi, ekspor CSV |
| Akun | Atur role, reset password, atur permission |

### 2.3 Atur Role Pengguna

1. Buka menu **Akun → Staff**.
2. Pilih **Role**: Owner, Admin (operasional), Kasir, atau Teknisi.
3. Set **Permission**: view, manage, delete, viewCost.
4. Klik **Simpan**.

### 2.4 Kelola Konten (Hero, Layanan, Galeri)

1. Buka menu **Konten → Kelola Konten**.
2. Pilih tab **Hero**, **Layanan**, atau **Galeri**.
3. Isi teks dan pilih foto (harus dari bucket **gallery** di Supabase).
4. Klik **Simpan**.
5. Halaman publik akan otomatis refresh (cache `site-content`).

### 2.5 Tarif & Estimasi

1. Buka menu **Tarif**.
2. Pilih **Jenis Peralatan** → **Kelompok** → masukkan estimasi harga per unit.
3. Klik **Simpan**.
4. Estimasi akan muncul otomatis di halaman Estimasi di website.

### 2.6 Audit Log

1. Buka menu **Audit**.
2. Filter **Action** = `content.*` atau `rate.*`.
3. Lihat **Waktu**, **User**, **Entity**, dan **EntityID**.

### 2.7 Backup & Restor

1. Gunakan fitur **Backup** di menu **Admin → Backup Data**.
2. Simpan file backup ke lokasi aman.
3. Untuk restore, pilih **Restore** dan pilih file backup yang diinginkan.

---

## 3. Teknisi (Technician)

### 3.1 Masuk ke Dashboard Teknisi

Masuk lewat menu **Order** atau **My Orders** setelah login.

### 3.2 Lihat Order yang Ditugaskan

1. Filter **Assigned to me**.
2. Buka order yang ditugaskan.

### 3.3 Isi Diagnosis & Estimasi

1. Klik **Edit Order**.
2. Isi **Diagnosis** (catatan masalah).
3. Pilih **Estimasi** (harga per unit) atau biarkan sistem hitung otomatis.
4. Klik **Simpan**.

### 3.4 Upload Foto Sebelum / Sesudah

1. Di halaman order, klik **Upload Foto**.
2. Pilih **Foto Sebelum** (kondisi rusak) dan **Foto Sesudah** (setelah perbaikan).
3. Pastikan foto maksimal 5 MB, format JPG/PNG/WebP.

### 3.5 Ubah Status Order

1. Pilih **Status** dari dropdown: Sedang Diproses, Sedang Selesai, atau Selesai.
2. Klik **Simpan**.

### 3.6 Larangan Teknisi

Jangan mengubah:
- total_amount
- customer_id
- device_id
- complaint
- equipment
- assigned_technician_id
- diambil

Hanya boleh mengubah:
- diagnosis
- estimated_finish_at
- status

### 3.7 Audit Log Teknisi

Setiap aksi (diagnosis, estimasi, foto, status) otomatis dicatat di **audit_logs** dengan awalan `order.*`.

---

## 4. Petunjuk Umum untuk Semua Pengguna

- **Konversi Booking → Order**: Teknisi atau admin harus mengkonversi booking menjadi order di dashboard admin.
- **Foto Galeri**: Foto harus diunggah lewat **Upload Foto** di halaman konten.
- **Cache**: Setelah perubahan konten (hero, tarif, galeri), tekan Refresh dua kali atau tunggu maksimal 1 menit.
- **Logout**: Klik **Logout** di pojok kanan atas setelah selesai.

---

## 5. Troubleshooting Ringkas

| Masalah | Solusi |
|---------|--------|
| Tidak dapat masuk ke admin | Pastikan email dan password benar, cek role di menu Akun → Staff. |
| Foto tidak terupload | Pastikan ukuran foto ≤ 5 MB, format JPG/PNG/WebP, dan koneksi internet stabil. |
| Status tidak update | Refresh halaman, bersihkan cache browser (Ctrl + Shift + R). |
| Error 403 (Akses ditolak) | Periksa role dan permission di menu Akun → Staff. |
| Build gagal (`npm run build`) | Pastikan env NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, dan SUPABASE_SERVICE_ROLE_KEY terisi di `.env.local`. |

---

Semua panduan ini wajib dipahami dan diikuti untuk menjamin kualitas layanan serta keamanan data.  
Jika ada pertanyaan, hubungi dukungan Nexora Data lewat WhatsApp atau email dukungan.