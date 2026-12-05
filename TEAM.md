# Team Documentation

## Project Context
- Stack: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, Supabase
- Package manager: npm
- Struktur: app/ (halaman RSC), components/ (home + admin + UI), lib/ (content, supabase, admin, tickets), supabase/migrations/, scripts/

## Commands
- Dev: `npm run dev` (Turbopack, http://localhost:3000)
- Build: `npm run build` (verifikasi produksi)
- Lint: `npm run lint` (eslint)
- Test: `npm test` (vitest unit test murni, tanpa database)

## Agent Responsibilities
- Baca AGENTS.md dan TEAM.md sebelum kerja.
- Rencana disetujui dulu untuk perubahan non-trivial.
- Implementasi, lalu verifikasi dengan command nyata.
- Catat hasil di docs/task-ledger.md.
- Laporkan: file berubah, command + output, risiko, rollback.

## Workflow
1. Baca AGENTS.md dan TEAM.md sebelum kerja.
2. Rencana disetujui dulu untuk perubahan non-trivial.
3. Implementasi, lalu verifikasi dengan command nyata.
4. Catat hasil di docs/task-ledger.md.
5. Laporkan: file berubah, command + output, risiko, rollback.

## Evidence Protocol
- Baca source sebelum mengubah.
- Pisahkan fakta, asumsi, rekomendasi.
- Jangan klaim test lulus tanpa menjalankan dan melampirkan output.
- Tandai yang belum terverifikasi sebagai `UNKNOWN` atau `PENDING VERIFICATION`.

## Git Checkpoint
- Checkpoint sebelum pekerjaan berisiko.
- Tidak ada operasi Git destruktif tanpa approval.

## Known Gaps
- `UNKNOWN — Verifikasi versi library Context7 sebelum mengimport API baru`
- `UNKNOWN — Pastikan RLS policies selesai sebelum migrasi skema berubah`