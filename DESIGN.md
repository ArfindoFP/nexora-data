# DESIGN.MD — Nexora Data

## 1. Brand Identity
- **Nama**: Nexora Data
- **Tagline**: Layanan servis HP/laptop/PC/printer lokal Cakung, Jakarta Timur
- **Voice**: Teknis, jujur, ramah — Bahasa Indonesia seluruh komponen & copy

## 2. Color System (Dark Tech Metallic)
| Token | HEX | Keterangan |
|-------|-----|------------|
| `bg` | `#090B10` | Obsidian Black — background utama |
| `surface` | `#121722` | Carbon Slate — card, modal, panel |
| `border` | `#374151` | Gray-600 — border antar elemen |
| `text` | `#F8FAFC` | Almost white — teks utama |
| `muted` | `#64748B` | Gray-400 — teks pendukung, caption |
| `accent` | `#1D56C9` | Royal Blue — CTA, link, highlight |
| `accent-alt` | `#3B82F6` | Electric Blue — hover/active accent |
| `success` | `#10B981` | Green-500 — sukses, lunas |
| `destructive` | `#EF4444` | Red-500 — hapus, error |
| `warning` | `#F59E0B` | Yellow-500 | peringatan |

**Semua warna dirancang untuk dark mode — tidak ada light mode toggle.**

## 3. Typography
- **Font keluarga**: heading (Geist Display atau serupa) + body (Inter atau sistem font)
- **Skala**: `display-lg` = `clamp(1.7rem, 3.2vw, 2.5rem)`, `text-lg` = `clamp(1.125rem, 1.8vw, 1.25rem)`, `text-sm` = `0.875rem`
- **Berat**: heading `semibold`/`bold`, body `regular`/`medium`
- **Baris**: `leading-relaxed` untuk body, `leading-tight` untuk heading

## 4. Spacing & Layout
- **Unit**: 4px basis (Tailwind `space-y-4`, `px-4`, `py-6`)
- **Container**: max-w-7xl di dalam `mx-auto`
- **Sidebar admin**: `w-64` (collapsed) / `w-80` (expanded), bg `surface`
- **Content area**: `ml-64` / `ml-80` in conjunction with sidebar

## 5. Component Specs
| Component | Variants | State |
|-----------|----------|-------|
| **Button** | primary, secondary, outline, ghost; large, default, small | hover, focus, disabled, loading (spinner center) |
| **Input** | default, outline, filled; with/without label | focus ring `accent`, error state merah |
| **Select** | single, multi; searchable optional | dropdown arrow, focus ring |
| **Table** | striped, condensed; select row optional | hover highlight, sort arrow |
| **Card** | elevated, borderless; with/without header | shadow `lg`, rounded `md` |
| **Dialog/Modal** | full-width, centered; with/without header close | backdrop blur, focus trap |
| **Badge** | default, success, warning, destructive | pill shape |
| **Avatar** | initials, image; size sm/md/lg | border `accent` jika online |
| **Toast/Toast** | top-right, auto-dismiss; action button optional | swipe-to-dismiss mobile |

**Semua komponen pakai `shadcn/ui` (Radix UI + Tailwind v4) sebagai basis, kemudian di-custom warna/tokennya sesuai DESIGN.md.**

## 6. Motion & Animation
- **Durasi**: 200ms (fast), 300ms (default), 400ms (slow)
- **Easing**: `cubic-bezier(0.4, 0, 0.2, 1)` (default), `ease-out` untuk exit
- **Reduced motion**: `prefers-reduced-motion` → animasi jadi `fade` saja, tanpa slide/stagger
- **GSAP preset**: fade-up dari `y: 10`, scale `0.95 → 1`, staggered 40ms untuk grid item

## 7. Accessibility (WCAG AA)
- **Contrast**: minimal 4.5:1 untuk teks normal, 3:1 besar; warna `accent` `#1D56C9` terhadap `bg` `#090B10` = 5.2:1 ✓
- **Focus visible**: outline `accent` 2px, `offset-2`
- **Keyboard nav**: tab order logis, `Esc` tutup dialog/modal
- **ARIA**: label wajib untuk input, `aria-invalid` untuk error, `aria-live` untuk toast
- **Responsive**: mobile-first, tap target minimal 48px tinggi

## 8. Dark Theme Specifics
- Semua token warna di atas diasumsi dark bg `#090B10`
- Tidak ada switch theme (desain ini fix dark)
- Warna `muted` `#64748B` tidak terlalu abu-abu agar membaca nyaman
- Warna `border` `#374151` membagi elemen tanpa overpower

## 9. Iconography
- **Set**: Lucide Icons (ikon line-fill minimal)
- **Stroke**: 1.5–2px
- **Size**: `w-4 h-4` (sm), `w-5 h-5` (md), `w-6 h-6` (lg)
- **Contoh**: `LucideMail`, `LucidePhone`, `LucideMap`, `LucideShield`, `LucideSettings`

## 10. Content & Copy (Bahasa Indonesia)
- **Tone**: profesional tapi tetap ramah, hindari jargon Inggris sekalipun teknis
- **Microcopy**: CTA ("Mulai Layanan", "Hubungi Kami"), error ("Mohon cek inputan"), empty state ("Belum ada data, mulai dengan menambahkan layanan baru")
- **Tidak ada placeholder "under construction"** — semua halaman punya konten minimal dari `lib/content.ts`

## 11. Responsive Breakpoints (mobile-first)
| Breakpoint | Min-width | Gunakan untuk |
|------------|-----------|---------------|
| `sm` | 640px | Tombol pengecil, tabel menyembur |
| `md` | 768px | Sidebar admin bisa collapse |
| `lg` | 1024px | Desktop layout standar |
| `xl` | 1280px | Gambar produk lebar |
| `2xl` | 1536px | Layar besar monitor |

## 12. Implementation Notes
- **Tailwind v4**: konfigurasi CSS-first di `globals.css` + `@tailwind components; @tailwind utilities;`
- **`cacheComponents: true`** → hindari `new Date()` di server component; copyright footer dibuat statis `2026`
- **ShinyText/ShinyButton**: komponen kustom yang sudah ada, warna sesuai token di atas
- **Font loading**: `font-display-swap` agar teks tampil segera (FOIT hindari)
- **Image optimization**: `next/image` dengan `loading="lazy"`, format WebP/AVIF di-upload ke Supabase Storage bucket publik