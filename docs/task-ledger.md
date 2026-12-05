# Task Ledger

Satu baris per task. Diisi saat eksekusi, bukan saat planning.

## Format
| Field | Isi |
|---|---|
| Task ID | `T-001` (urut, stabil) |
| Description | Satu kalimat, hasil yang diharapkan |
| Specialist | Agent yang mengerjakan |
| Skills | Skill yang di-load (maks 3) dan alasan singkat |
| Status | `pending` / `in progress` / `blocked` / `done` / `dropped` |
| Dependencies | Task ID lain, approval, atau layanan eksternal |
| Files changed | Path relatif |
| Tests | Command yang dijalankan |
| Evidence | Output nyata atau `path:line` |
| Result | Lulus/gagal + catatan singkat |

## Aturan
- Satu task = satu perubahan yang bisa diverifikasi.
- Status `done` hanya setelah verifikasi dijalankan dan output dicatat.
- Perubahan di luar scope dicatat sebagai task baru, tidak diselipkan.
- Jangan hapus baris lama; update statusnya.

## Ledger
| Task ID | Description | Specialist | Skills | Status | Dependencies | Files changed | Tests | Evidence | Result |
|---|---|---|---|---|---|---|---|---|---|
| — | Belum ada task | — | — | — | — | — | — | — | — |