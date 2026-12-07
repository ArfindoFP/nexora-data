# Perbaikan daftar admin dan keamanan ekspor

## Tujuan
Cegah daftar admin menyembunyikan data lama karena batas query, dan lindungi unduhan CSV serta respons HTTP dari risiko yang sudah ditemukan audit.

## Cakupan
- Daftar utama: order, pelanggan, invoice, booking, perangkat, garansi, dan testimoni.
- Pakai tombol **Muat lagi** dan jumlah total; jangan mengambil semua baris sekaligus.
- Pertahankan izin akses, pencarian/filter saat ini, metrik, aksi, dan urutan data.
- Tambahkan header keamanan HTTP global yang kompatibel dengan aplikasi Next.js saat ini.
- Netralisir teks berbahaya sebagai formula spreadsheet di setiap sel data CSV.
- Periksa dan hilangkan query dashboard lain yang masih mengambil tabel tak berbatas.
- Catat perubahan dan bukti verifikasi di `docs/task-ledger.md`.

## Bukan cakupan
- Mengubah desain visual keseluruhan, menambah dependency, mengubah skema bisnis, atau mengubah hak akses.
- CSP ketat belum ditambahkan karena perlu inventaris skrip, font, gambar, dan koneksi eksternal; kebijakan yang salah dapat mematikan situs.
- Tidak menyentuh perubahan toast dan perubahan lokal lain yang sudah ada.

## Pendekatan
1. **Pagination server-side per navigasi halaman**: akurat dan membatasi data per halaman, tetapi mengubah pencarian/filter/sort menjadi parameter server dan menambah kompleksitas antarmuka.
2. **Tombol “Muat lagi” dengan API ber-offset**: menambah data sedikit demi sedikit, mempertahankan daftar dan pencarian client yang ada, menampilkan `jumlah dimuat dari total`; ini pilihan yang diminta untuk semua modul utama.
3. **Menaikkan atau menghapus limit**: paling kecil perubahannya, tetapi tetap menyembunyikan baris setelah batas PostgREST atau mengirim semua data sekaligus.

## Keputusan
Pakai pendekatan 2 untuk tujuh daftar utama. Gunakan endpoint admin berhalaman yang sudah ada; tambahkan endpoint booking yang mengikuti pola autentikasi, izin, validasi query, RLS, dan bentuk respons standar. Gunakan ukuran halaman kecil dan tetap agar beban tetap terkendali. Header keamanan memakai konfigurasi `headers()` Next.js: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, dan HSTS untuk HTTPS. CSV mengawali teks yang berpotensi ditafsirkan sebagai formula dengan apostrof, tanpa mengubah nilai numerik.

## Pengujian
- Unit test membuktikan teks formula dinetralisir sambil mempertahankan quoting CSV dan angka.
- Tes query pagination pada endpoint/API yang dibuat atau diubah; autentikasi/izin tetap diwajibkan.
- Jalankan `npm test`, `npx tsc --noEmit`, `npx eslint .`, dan `npm run build`.
- Migrasi `026_invoice_outstanding.sql` sudah ada tetapi penerapannya ke Supabase live tidak termasuk; harus diterapkan sebelum kode dashboard terkait di-deploy.
