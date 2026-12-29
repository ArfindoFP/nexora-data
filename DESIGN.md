# Sistem Desain Nexora Data

## Identitas

Nexora Data melayani servis HP, laptop, PC, dan printer di Pulo Gebang, Cakung, Jakarta Timur. Bahasa antarmuka dan komentar kode: Bahasa Indonesia. Nada: teknis, jujur, langsung, dan ramah.

Situs publik membangun kepercayaan dan memudahkan pelanggan menghubungi toko atau memeriksa layanan. Dashboard admin mendukung pekerjaan operasional yang padat: menemukan order, membaca status, memproses data, dan menjalankan aksi dengan cepat.

## Dua konteks visual

### Situs publik: terang dan editorial

Situs publik memakai latar terang dengan bidang navy untuk hero atau bagian yang memerlukan kontras. Jangan menggelapkan seluruh situs publik hanya karena dashboard memakai tema gelap.

| Peran | Token CSS | Nilai |
|---|---|---|
| Latar halaman | `--color-paper` | `#f6f7f9` |
| Latar sekunder | `--color-paper-deep` | `#e9edf2` |
| Permukaan kartu | `--color-card` | `#ffffff` |
| Teks utama | `--color-ink` | `#0b1220` |
| Teks sekunder | `--color-ink-soft` | `#1e293b` |
| Garis | `--color-line` | `#e2e8f0` |
| Navy | `--color-navy` | `#061024` |
| Navy sekunder | `--color-navy-soft` | `#0a1730` |
| Aksen elektrik | `--color-electric` | `#1e5eff` |
| Aksen hover | `--color-electric-soft` | `#4f8bff` |
| Chrome | `--color-chrome` | `#eef2f7` |
| Teks terang di bidang gelap | `--color-dim` | `#cbd5e1` |
| Status hidup | `--color-live` | `#16a34a` |

Warna kontekstual seperti merah untuk error dan hijau untuk keberhasilan hanya dipakai untuk makna statusnya, bukan dekorasi.

### Dashboard admin: dark SaaS zinc

Token dashboard berada di `.nx-block` pada `app/globals.css`, disediakan untuk shell melalui `components/ui/app-dashboard-shell-utils/app-block-kit.tsx`. Scope ini menjaga situs publik tetap memakai tema terang.

| Peran | Token CSS | Nilai |
|---|---|---|
| Latar utama | `--bjork-bg` | `#09090b` |
| Panel | `--bjork-panel` | `#111113` |
| Permukaan | `--bjork-surface` | `rgba(24, 24, 27, 0.7)` |
| Permukaan hover | `--bjork-surface-hover` | `rgba(255, 255, 255, 0.04)` |
| Permukaan aktif | `--bjork-surface-active` | `rgba(255, 255, 255, 0.07)` |
| Teks utama | `--bjork-text` | `#fafafa` |
| Teks sekunder | `--bjork-text-medium` | `#d4d4d8` |
| Teks redup | `--bjork-text-muted` | `#a1a1aa` |
| Batas | `--bjork-border` | `rgba(255, 255, 255, 0.1)` |
| Batas kuat | `--bjork-border-strong` | `rgba(255, 255, 255, 0.16)` |
| Aksen | `--bjork-accent` | `#3b82f6` |
| Aksen teks | `--blk-accent-ink` | `#60a5fa` |
| Isi aksen tombol | `--blk-accent-fill` | `#3b82f6` |
| Teks tombol aksen | `--blk-accent-fill-ink` | `#ffffff` |
| Seri chart utama | `--bjork-chart-primary` | `#3b82f6` |
| Seri chart pembanding | `--bjork-chart-secondary` | `#10b981` |
| Status berhasil | `--blk-success` | `#a7f3d0` |
| Status peringatan | `--blk-warning` | `#fde68a` |
| Status error | `--blk-error` | `#fecaca` |

Aturan tema: identitas dark SaaS di dashboard berasal dari latar zinc netral, panel berlapis, batas halus, dan aksen biru elektrik yang dipakai untuk fokus atau aksi utama. Jangan mengganti nilai token terpusat dengan warna ad hoc tanpa kebutuhan yang jelas.

## Tipografi

- `--font-display`: Space Grotesk untuk heading dan display, memberi karakter teknis yang tegas.
- `--font-sans`: Plus Jakarta Sans lokal untuk teks antarmuka, menjaga tampilan konsisten tanpa bergantung pada font sistem pengguna.
- Gunakan ukuran responsif yang sudah ada di kelas komponen dan `app/globals.css`; jangan membuat skala kedua yang saling bertentangan.
- Heading memakai bobot medium hingga bold dan line-height rapat. Paragraf memakai line-height yang nyaman dibaca.
- `font-mono` digunakan terbatas untuk kode tiket, SKU, angka teknis, atau nilai yang perlu disejajarkan, bukan untuk paragraf atau semua label.
- Uppercase dan tracking lebar bukan gaya default. Simpan untuk konteks kecil yang benar-benar perlu dibedakan, seperti header kolom atau eyebrow halaman.

## Tata letak dan responsif

- Situs publik memakai `.container-page` dengan lebar maksimum 1200px dan padding responsif yang didefinisikan di `app/globals.css`.
- Situs publik menggunakan komposisi editorial yang mengikuti konten: hero, layanan, proses, tarif, galeri, testimoni, kontak. Tidak setiap bagian harus menjadi grid kartu yang seragam.
- Dashboard mengisi viewport. Sidebar desktop dapat diciutkan dari 244px ke 64px; pada layar kecil navigasi berpindah ke drawer.
- Tabel operasional dapat lebar. Pastikan tetap dapat digunakan pada viewport kecil melalui pola per modul, tanpa menghilangkan informasi atau aksi penting.
- Breakpoint Tailwind proyek: `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px, `2xl` 1536px.
- Hindari overflow horizontal, teks terpotong tanpa cara melihat nilai lengkap, dan target sentuh yang sulit dijangkau.

## Komponen dan sumber implementasi

| Area | Sumber utama |
|---|---|
| Token global, tipografi, focus, reduced motion | `app/globals.css` |
| Header, navigasi, footer situs | `components/site-header.tsx`, `components/site-nav-mobile.tsx`, `components/site-chrome.tsx`, `components/ui/wordmark-footer.tsx` |
| Primitive situs publik | `components/ui/` |
| Shell dashboard dan navigasi | `components/admin/admin-shell.tsx`, `components/ui/app-dashboard-shell-utils/app-block-kit.tsx` |
| Header halaman, card, panel, badge, statistik, empty state | `components/admin/ui.tsx` |
| Input dan tombol dashboard | `components/admin/form-controls.tsx` |
| Dialog konfirmasi, toast, tabel, dan chart admin | `components/admin/confirm-dialog.tsx`, `components/admin/toast.tsx`, `components/admin/charts.tsx`, `components/admin/chart-recharts.tsx` |

Gunakan komponen yang sudah ada dan pertahankan kontrak perilakunya. Jangan menambahkan dependensi UI baru untuk pola yang bisa ditangani komponen proyek.

### Tombol dan form

- Aksi utama harus jelas; aksi berbahaya memakai gaya destructive yang sudah tersedia.
- Setiap input memiliki label terlihat. Placeholder hanya contoh, bukan pengganti label.
- Tampilkan keadaan disabled, loading, error, dan sukses bila sesuai dengan alur nyata.
- Gunakan tombol untuk aksi dan tautan untuk navigasi.

### Data, tabel, dan status

- Pertahankan label status dari `lib/admin/format.ts`; status adalah informasi domain, bukan dekorasi.
- Badge hanya untuk status atau label bermakna.
- Format rupiah, tanggal, dan nomor tiket mengikuti helper `lib/admin/` yang sudah ada.
- Setiap daftar data menjaga keadaan loading, kosong, error, dan hasil filter kosong sesuai pola modul.

## Ikon dan aset

- Gunakan ikon hanya bila membantu mengenali aksi atau kategori; jangan menambahkan ikon sebagai ornamen di setiap heading atau card.
- Ikon dekoratif disembunyikan dari pembaca layar; tombol ikon-only wajib memiliki nama aksesibel.
- Foto publik berasal dari aset proyek atau bucket galeri yang dikelola. Pertahankan kredit foto yang disediakan `lib/media.ts`.
- Jangan membuat logo, foto orang, avatar, testimoni, atau statistik baru tanpa sumber nyata dan arahan eksplisit.

## Gerak

- Durasi dan easing global tersedia di `lib/motion.ts`; transisi komponen memakai token atau kelas lokal yang konsisten.
- Gerak harus memberi umpan balik atau membantu orientasi. Jangan menganimasikan semua elemen hanya untuk dekorasi.
- Patuhi `prefers-reduced-motion`; CSS global, Motion hooks, dan utilitas komponen yang ada menangani kebutuhan ini.
- Untuk transisi antarmuka baru, gunakan durasi singkat sekitar 150–320ms bila sesuai pola sekitar. Durasi scene yang lebih panjang hanya untuk animasi konten publik yang memang memerlukannya, bukan state kontrol admin.
- Jangan mengklaim semua animasi selalu 200–400ms: implementasi saat ini juga memakai transisi mikro dan reveal yang lebih panjang.

## Aksesibilitas

- Kontras teks normal minimal 4.5:1 dan teks besar minimal 3:1. Uji pasangan foreground/background aktual, bukan nilai warna secara terpisah.
- Gunakan fokus keyboard terlihat; jangan menghapus outline tanpa pengganti yang setara.
- Pastikan urutan Tab logis, kontrol dapat dipakai dengan keyboard, dialog dapat ditutup dengan Escape, dan kontrol punya nama aksesibel.
- Gunakan elemen semantik, heading berurutan, alt gambar yang sesuai, serta label terlihat pada field.
- Jangan mengandalkan warna saja untuk membedakan status atau aksi.

## Hal yang harus dipertahankan saat perubahan UI

- Bahasa UI Bahasa Indonesia dan isi bisnis yang benar.
- Route, query, handler, payload API, permission, serta tautan WhatsApp yang sudah ada.
- Identitas warna dan perbedaan konteks publik-terang/admin-gelap.
- Keadaan loading, empty, error, disabled, dan fokus yang relevan.
- Perilaku responsif serta dukungan `prefers-reduced-motion`.
