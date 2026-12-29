# Panduan Google Analytics 4 (GA4) + halaman Analitik

Tanggal: 2026-12-20. Panduan ini untuk owner dan pengelola situs. Tidak ada
nilai rahasia di dokumen ini.

Fitur yang dipasang:

- Tag gtag di situs publik saja (`/admin`, `/admin/*`, dan `/selamat-datang`
  dikecualikan).
- Halaman owner-only `/admin/analitik`: pengunjung, tampilan halaman, sesi,
  durasi, tren, halaman terpopuler, halaman masuk, sumber trafik, perangkat,
  jam ramai, aksi penting pengunjung, dan penjelasan singkat di setiap grafik.
- Data diambil server-side lewat GA4 Data API memakai **service account**
  (JSON key di env), di-cache ±15 menit. Tidak ada dependency baru dan tidak ada
  migrasi database.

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
| `GA4_SERVICE_ACCOUNT_KEY` | Isi file JSON key service account (satu baris utuh) | Server-only |

Jangan pernah memberi prefix `NEXT_PUBLIC_` pada dua variabel server di atas, dan
jangan commit `.env.local`.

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

## B. Buat service account di Google Cloud (±10 menit, sekali saja)

Dulu kode memakai OAuth refresh token. Token itu kedaluwarsa setelah ±7 hari
selama OAuth consent screen masih **Testing** dan muncul sebagai
`invalid_grant`. Sekarang kode memakai **service account**, yang tidak punya
masa berlaku.

Di https://console.cloud.google.com:

1. Buat/pilih project (mis. `nexora-analytics`).
2. Buka **APIs & Services → Library**, cari **Google Analytics Data API**, klik
   **Enable**.
3. Buka **IAM & Admin → Service Accounts → Create service account**.
   - Name: `nexora-ga4-reader`.
   - Role: tidak perlu role Google Cloud apa pun (akses diberikan di GA4).
4. Buka service account tersebut → **Keys → Add key → Create new key → JSON**.
   File JSON otomatis terunduh.
   - Bila tombol key nonaktif karena org policy, ubah constraint
     `iam.disableServiceAccountKeyCreation` menjadi **Not enforced** di project
     tersebut, buat key, lalu kembalikan sesuai kebijakan organisasi.
5. Catat email service account
   (`nexora-ga4-reader@<project>.iam.gserviceaccount.com`).

Jangan simpan file JSON di dalam repo. Setelah env hosting terisi, hapus file
tersebut dari komputer.

## C. Beri service account akses Viewer ke properti GA4 (±5 menit)

Opsi 1 — lewat UI:

1. GA4 → **Admin → Property access management → + Add users**.
2. Masukkan email service account, pilih role **Viewer**, simpan.

UI GA4 menolak email service account untuk sebagian properti
("*Email ini tidak cocok dengan Akun Google*"). Bila itu terjadi, pakai opsi 2.

Opsi 2 — lewat Analytics Admin API (butuh akun yang sudah jadi Administrator
properti):

1. Ambil access token OAuth dengan scope
   `https://www.googleapis.com/auth/analytics.manage.users`. Cara cepat: OAuth
   Playground, centang **Use your own OAuth credentials**, isi Client ID/Secret
   milik Anda, lalu authorize dengan akun Administrator GA4.
2. Kirim permintaan berikut (pakai `v1alpha`, bukan `v1beta`):

   ```bash
   curl -sS -X POST \
     -H "Authorization: Bearer $TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"user":"nexora-ga4-reader@<project>.iam.gserviceaccount.com","roles":["predefinedRoles/viewer"]}' \
     "https://analyticsadmin.googleapis.com/v1alpha/properties/<PROPERTY_ID>/accessBindings"
   ```

3. Balasan `200` berisi `predefinedRoles/viewer` berarti akses sudah aktif.

## D. Isi `.env.local` dan hosting

Tempel seluruh isi file JSON key sebagai **satu baris** di satu variabel:

```env
NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX
GA4_PROPERTY_ID=123456789
GA4_SERVICE_ACCOUNT_KEY={"type":"service_account","project_id":"nexora-analytics","private_key_id":"...","private_key":"-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n","client_email":"nexora-ga4-reader@nexora-analytics-518408.iam.gserviceaccount.com",...}
```

- `private_key` harus tetap memakai escape `\n` seperti di file JSON; jangan
  diubah menjadi baris baru sungguhan. Bila ditempel lewat UI hosting, gunakan
  mode teks biasa (bukan editor yang mengubah tanda kutip).
- Hapus variabel lama `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, dan
  `GOOGLE_REFRESH_TOKEN`.
- Restart `npm run dev`. Env baru hanya terbaca saat server start.
- Untuk hosting (mis. Vercel), tambahkan kedua variabel server yang sama di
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
| Halaman menampilkan **Analitik belum dikonfigurasi** | Salah satu env kosong, `GA4_SERVICE_ACCOUNT_KEY` bukan JSON valid/terpotong, `GA4_PROPERTY_ID` bukan angka, atau `NEXT_PUBLIC_GA_MEASUREMENT_ID` tidak berformat `G-...` | Periksa `.env.local`/hosting, pastikan JSON key utuh satu baris, restart server atau deploy ulang |
| **Kredensial service account Google Analytics ditolak** | Key sudah dihapus/dinonaktifkan, atau `private_key` rusak (escape `\n` berubah jadi baris baru) | Buat key baru di bagian B.4, ganti nilai `GA4_SERVICE_ACCOUNT_KEY`, lalu restart/deploy |
| **Service account belum diberi akses Viewer... atau Data API belum diaktifkan** | Service account belum jadi Viewer di properti GA4, atau Google Analytics Data API belum di-Enable | Ulangi bagian C (UI atau Admin API), lalu pastikan Data API aktif di project yang sama |
| **Kunci service account Google Analytics tidak valid** | `private_key` bukan PEM atau isinya terpotong | Salin ulang seluruh isi file JSON key; jangan edit manual |
| **Kuota Google Analytics sedang penuh** | Batas request GA4 Data API sementara tercapai | Tunggu beberapa menit, lalu muat ulang halaman |
| Data selalu 0 padahal Realtime ada isinya | Laporan standar GA4 belum selesai diproses, atau Measurement ID tidak cocok dengan stream | Tunggu 24–48 jam; cocokkan `NEXT_PUBLIC_GA_MEASUREMENT_ID` dengan Data Stream |
| GA4 menolak email service account saat **Add users** | Sebagian properti hanya menerima akun Google biasa lewat UI | Pakai Analytics Admin API (`v1alpha`, scope `analytics.manage.users`) seperti bagian C opsi 2 |
| Request gtag tidak muncul di `/` | `NEXT_PUBLIC_GA_MEASUREMENT_ID` belum ada saat build/restart | Isi env lalu restart `npm run dev` atau deploy ulang |
| Kartu **Aksi penting pengunjung** masih kosong | Belum ada klik/form sejak versi ini deploy, atau pengunjung memakai pemblokir iklan | Tunggu 24–48 jam setelah deploy; cek cepat lewat GA4 DebugView/Realtime |
| Jam di **Jam ramai (WIB)** bergeser | Zona waktu properti GA4 bukan Asia/Jakarta | GA4 → Admin → Property settings → Time zone: Indonesia (Jakarta) |

Catatan keamanan: halaman `/admin/analitik` hanya bisa dibuka owner lewat
`requireOwnerPage()`. Pesan error tidak pernah menampilkan token, secret, atau
isi respons mentah Google; detail teknis hanya ditulis ke log server.

