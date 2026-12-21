# Panduan Google Analytics 4 (GA4) + halaman Analitik

Tanggal: 2026-12-20. Panduan ini untuk owner dan pengelola situs. Tidak ada
nilai rahasia di dokumen ini.

Fitur yang dipasang:

- Tag gtag di situs publik saja (`/admin`, `/admin/*`, dan `/selamat-datang`
  dikecualikan).
- Halaman owner-only `/admin/analitik`: pengunjung, tampilan halaman, sesi,
  durasi, tren, halaman terpopuler, halaman masuk, sumber trafik, perangkat,
  jam ramai, aksi penting pengunjung, dan penjelasan singkat di setiap grafik.
- Data diambil server-side lewat GA4 Data API dengan OAuth refresh token,
  di-cache ±15 menit. Tidak ada dependency baru dan tidak ada migrasi database.

## Event yang dilacak di situs publik

| Event | Tercatat saat |
|---|---|
| `klik_whatsapp` | Pengunjung mengeklik tautan `wa.me` / `api.whatsapp.com` |
| `klik_telepon` | Pengunjung mengeklik tautan `tel:` |
| `klik_email` | Pengunjung mengeklik tautan `mailto:` |
| `booking_terkirim` | Form booking berhasil dikirim dan mendapat nomor referensi |
| `kontak_terkirim` | Form kontak dikirim (membuka WhatsApp dengan pesan terisi) |

- Event mulai terhitung sejak versi ini di-deploy; tidak ada data mundur.
- Tidak perlu konfigurasi tambahan di GA4; nama event langsung terbaca Data API.
- Pengunjung dengan pemblokir iklan tidak terlacak, jadi angka bisa lebih kecil
  dari kenyataan.

## Variabel lingkungan

| Env | Dipakai | Rahasia? |
|---|---|---|
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Tag gtag di browser, format `G-...` | Tidak |
| `GA4_PROPERTY_ID` | ID properti GA4, angka saja | Server-only |
| `GOOGLE_CLIENT_ID` | OAuth client (Web application) | Server-only |
| `GOOGLE_CLIENT_SECRET` | Rahasia OAuth client | Server-only |
| `GOOGLE_REFRESH_TOKEN` | Token baca GA4 dari OAuth Playground | Server-only |

Jangan pernah memberi prefix `NEXT_PUBLIC_` pada empat variabel server di atas,
dan jangan commit `.env.local`.

## A. Siapkan properti GA4 (±10 menit, sekali saja)

1. Buka https://analytics.google.com dan login dengan akun pemilik bisnis.
2. Buat **Account** (mis. `Nexora Data`) lalu **Property** `Nexora Data Website`.
   Pilih zona waktu **Indonesia (Jakarta)**, mata uang **IDR (Rupiah)**.
3. Buka **Admin → Data Streams → Add stream → Web**.
   - URL: `https://www.nexora-data.com`
   - Stream name: `Situs Nexora Data`
4. Catat **Measurement ID** (`G-XXXXXXXXXX`) dari stream tersebut.
5. Catat **Property ID** (angka saja, mis. `123456789`) dari **Admin → Property
   settings**, atau dari URL browser `.../a123456789p123456789` (ambil angka
   setelah huruf `p`).

## B. Buat OAuth client di Google Cloud (±10 menit, sekali saja)

Akun Gmail yang dipakai di Google Cloud harus punya akses **Viewer** (atau
lebih) ke properti GA4. Kalau Gmail developer berbeda dari pemilik GA4:

1. Di GA4 buka **Admin → Property access management → + Add users**.
2. Masukkan Gmail developer, pilih role **Viewer**, simpan.

Lalu di https://console.cloud.google.com:

1. Buat project baru (mis. `nexora-analytics`).
2. Buka **APIs & Services → Library**, cari **Google Analytics Data API**, klik
   **Enable**. Pastikan API ini aktif di project yang sama dengan OAuth client.
3. Buka **APIs & Services → OAuth consent screen**:
   - User type **External** (untuk Gmail pribadi) atau **Internal** (Google
     Workspace).
   - Isi nama aplikasi, email dukungan, dan email developer. Simpan.
   - Bila status masih **Testing**, tambahkan Gmail yang akan dipakai di
     **Test users**.
   - Untuk produksi jangka panjang, publikasikan aplikasi (**Publish app**).
     Selama masih **Testing**, refresh token kedaluwarsa setelah 7 hari.
4. Buka **APIs & Services → Credentials → Create credentials → OAuth client
   ID**.
   - Application type: **Web application**.
   - Name: `Nexora Analytics Admin`.
   - **Authorized redirect URIs**: tambahkan
     `https://developers.google.com/oauthplayground`.
5. Simpan, lalu catat **Client ID** dan **Client Secret**.

## C. Ambil refresh token lewat OAuth Playground (±5 menit)

1. Buka https://developers.google.com/oauthplayground.
2. Klik ikon gerigi di kanan atas, centang **Use your own OAuth credentials**,
   lalu tempel **Client ID** dan **Client Secret** dari langkah B.5.
3. Di **Step 1**, masukkan scope berikut lalu klik **Authorize APIs**:
   ```
   https://www.googleapis.com/auth/analytics.readonly
   ```
4. Pilih Gmail yang sudah punya akses Viewer ke properti GA4 dan setujui izin.
   Jika muncul peringatan aplikasi belum diverifikasi, lanjutkan lewat
   **Advanced → Go to ...** hanya untuk aplikasi milik Anda sendiri.
5. Di **Step 2**, klik **Exchange authorization code for tokens**. Salin nilai
   **Refresh token** (biasanya diawali `1//`).

Jangan bagikan refresh token, Client Secret, atau file `.env.local` ke siapa
pun. Kalau tidak sengaja bocor, hapus OAuth client di Google Cloud lalu buat
ulang.

## D. Isi `.env.local` dan hosting

Tambahkan/ubah baris berikut di `.env.local` (nilai contoh, ganti dengan milik
Anda):

```env
NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX
GA4_PROPERTY_ID=123456789
GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxx
GOOGLE_REFRESH_TOKEN=1//xxxxxxxx
```

- Hapus variabel lama `GA4_CLIENT_EMAIL` dan `GA4_PRIVATE_KEY` bila masih ada;
  keduanya tidak dipakai lagi.
- Restart `npm run dev`. Env baru hanya terbaca saat server start.
- Untuk hosting (mis. Vercel), tambahkan kelima variabel yang sama di
  Environment Variables, lalu deploy ulang. `NEXT_PUBLIC_GA_MEASUREMENT_ID`
  harus sudah ada saat build karena ditanam ke HTML.

## E. Verifikasi

1. Buka situs publik dari HP atau mode incognito, tunggu ±1–2 menit.
2. Di GA4 → **Reports → Realtime**, pastikan minimal 1 pengguna aktif muncul.
3. Buka `/admin` di browser yang sama; path admin tidak boleh muncul di GA4
   Realtime.
4. Login dashboard admin sebagai owner, buka menu **Analitik**. Pastikan empat
   kartu ringkasan, tren, halaman terpopuler, sumber trafik, dan perangkat
   terisi.
5. Data laporan standar GA4 bisa butuh **24–48 jam** untuk lengkap. Sebelum itu
   halaman menampilkan angka 0 dan empty state yang rapi. Data halaman
   di-cache sekitar 15 menit.

## F. Troubleshooting

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| Halaman menampilkan **Analitik belum dikonfigurasi** | Salah satu dari lima env kosong, `GA4_PROPERTY_ID` bukan angka, atau `NEXT_PUBLIC_GA_MEASUREMENT_ID` tidak berformat `G-...` | Periksa `.env.local`/hosting, pastikan tidak ada spasi/baris terpotong, restart server atau deploy ulang |
| **Kredensial Google Analytics ditolak** | Refresh token kedaluwarsa/dicabut, Client ID/Secret salah, atau OAuth client bukan tipe Web application | Ulangi bagian C (ambil refresh token baru). Pastikan redirect URI persis `https://developers.google.com/oauthplayground` |
| **Akun Google belum diberi akses Viewer... atau Data API belum diaktifkan** | Gmail yang dipakai saat OAuth belum menjadi Viewer di properti GA4, atau Google Analytics Data API belum di-Enable | Tambahkan Gmail tersebut sebagai Viewer di GA4, lalu aktifkan Google Analytics Data API di project Google Cloud yang sama dengan OAuth client |
| **Kuota Google Analytics sedang penuh** | Batas request GA4 Data API sementara tercapai | Tunggu beberapa menit, lalu muat ulang halaman |
| Data selalu 0 padahal Realtime ada isinya | Laporan standar GA4 belum selesai diproses, atau Measurement ID tidak cocok dengan stream | Tunggu 24–48 jam; cocokkan `NEXT_PUBLIC_GA_MEASUREMENT_ID` dengan Data Stream |
| Analitik berhenti bekerja setelah ±7 hari | OAuth app masih berstatus **Testing** sehingga refresh token kedaluwarsa | Publikasikan app di OAuth consent screen, atau ulangi bagian C untuk mengambil token baru |
| Request gtag tidak muncul di `/` | `NEXT_PUBLIC_GA_MEASUREMENT_ID` belum ada saat build/restart | Isi env lalu restart `npm run dev` atau deploy ulang |
| Kartu **Aksi penting pengunjung** masih kosong | Belum ada klik/form sejak versi ini deploy, atau pengunjung memakai pemblokir iklan | Tunggu 24–48 jam setelah deploy; cek cepat lewat GA4 DebugView/Realtime |
| Jam di **Jam ramai (WIB)** bergeser | Zona waktu properti GA4 bukan Asia/Jakarta | GA4 → Admin → Property settings → Time zone: Indonesia (Jakarta) |

Catatan keamanan: halaman `/admin/analitik` hanya bisa dibuka owner lewat
`requireOwnerPage()`. Pesan error tidak pernah menampilkan token, secret, atau
isi respons mentah Google; detail teknis hanya ditulis ke log server.

