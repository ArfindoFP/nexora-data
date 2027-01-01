# Runbook: Security Monitoring CCTV

**Dibuat:** 2027-01-01  
**Migrasi:** `054_fix_security_monitor.sql`  
**Cron:** `/api/cron/security-monitor` — tiap 15 menit

## Tujuan

Deteksi percobaan serangan (brute force login, spam form, prober tiket/garansi, abuse klaim Telegram) dengan membaca tabel `rate_limits` dan mengirim alert ke `audit_logs` + email owner.

## Titik Pantau

| Jenis alert | Key | Ambang | Aksi |
|---|---|---|---|
| Brute force login admin | `admin-login:<ip>` | ≥8 / 5 menit | Alert high |
| Login gagal berulang | `admin-login-fail:<ip>` | ≥5 / 5 menit | Alert high |
| Spam booking | `booking:ip:<ip>` | ≥5 / jam | Alert high |
| Spam testimoni | `testimonial:ip:<ip>` | ≥5 / jam | Alert high |
| Prober cek status | `status:ip:<ip>` | ≥15 / 10 menit | Alert high |
| Prober garansi | `warranty:ip:<ip>` | ≥15 / 10 menit | Alert high |
| Klaim Telegram abuse | `telegram-claim:<id>` | ≥5 / 15 menit | Alert high |

## Cara Kerja

1. Cron jalan tiap 15 menit (GitHub Actions `.github/workflows/security-monitor.yml`, karena Vercel paket Hobby tidak boleh cron 15 menit).
2. Baca `rate_limits` yang `reset_at > now`.
3. Deteksi key mencurigakan lewat `lib/admin/security-monitor.ts` (`detectSuspicious`).
4. Cek duplikat: apakah alert type + key sudah tercatat dalam 15 menit terakhir di `audit_logs.action='security.alert'`.
5. Insert alert baru ke `audit_logs` (`entity='rate_limits'`, `entity_id=<key>`, `metadata={ type, key, count, ip, severity }`).
6. Kirim email ke owner via Resend (`sendSecurityAlertEmail`) — kalau env `RESEND_API_KEY` + `ALERT_EMAIL_TO` terisi.

## Setup Email Alert

**Env wajib** (tanpa env ini, alert hanya masuk `audit_logs`, tidak error):

```
RESEND_API_KEY=re_xxxxxxxx
ALERT_EMAIL_TO=owner@nexora-data.com
ALERT_EMAIL_FROM=alert@nexora-data.com  # opsional, default onboarding@resend.dev
```

**Cara mendapatkan key Resend:**
1. https://resend.com → daftar.
2. Menu **API Keys → Create API Key** (permission: Sending access).
3. Copy key `re_...` (hanya muncul sekali).
4. Pasang di `.env.local` (lokal) dan **Vercel Dashboard → Environment Variables** (production).

**Tanpa verifikasi domain:** pengirim harus `onboarding@resend.dev` dan penerima = email pemilik akun Resend.  
**Dengan verifikasi domain:** bisa pakai pengirim custom `alert@nexora-data.com` + kirim ke email mana pun (setup SPF/DKIM di DNS).

## Cek Alert di Dashboard Admin

1. Buka `/admin/keamanan` (khusus owner) atau query langsung:
   ```sql
   SELECT * FROM audit_logs
   WHERE action = 'security.alert'
   ORDER BY created_at DESC LIMIT 20;
   ```
2. Kolom `metadata` berisi: `{ type, key, count, ip, severity, label }`.

## Respons Manual

Saat terima email alert:
1. Buka **Vercel Dashboard → Firewall → IP Rules**.
2. **Blokir IP** yang tercatat di alert (kalau terus mencoba).
3. Cek `audit_logs` untuk melihat pattern selengkapnya.
4. Kalau abuse parah: ban IP di level Cloudflare/DNS atau aktifkan **Attack Mode** di Vercel Firewall.

## Cron Proteksi

Endpoint `/api/cron/security-monitor` dilindungi header:
```
Authorization: Bearer <CRON_SECRET>
```

Generate secret (wajib di env):
```bash
node -e "console.log('nx_cron_' + require('crypto').randomBytes(32).toString('base64url'))"
```
Pasang di `.env.local` + Vercel env var.

## Log Contoh

**Alert tersimpan di `audit_logs`:**
```json
{
  "action": "security.alert",
  "entity": "rate_limits",
  "entity_id": "admin-login:1.2.3.4",
  "metadata": {
    "type": "brute_force_login",
    "key": "admin-login:1.2.3.4",
    "count": 9,
    "ip": "1.2.3.4",
    "severity": "high",
    "label": "Brute force login admin"
  }
}
```

**Email ke owner:**
```
Subject: [SECURITY] Brute force login admin — 1.2.3.4
Body:
  🚨 Alert Keamanan Nexora Data
  Jenis: Brute force login admin
  IP/Key: 1.2.3.4
  Jumlah percobaan: 9
  Severity: high

  Aksi yang bisa diambil:
  - Cek Vercel Firewall
  - Blokir IP 1.2.3.4 jika terus mencoba
  - Cek audit log di dashboard admin untuk detail
```

## Testing Lokal

1. Jalankan dev server (`npm run dev`).
2. Set env `CRON_SECRET`, `RESEND_API_KEY`, `ALERT_EMAIL_TO` di `.env.local`.
3. Panggil cron manual:
   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/security-monitor
   ```
4. Cek response JSON: `{ newAlerts: X, emailSent: Y }`.
5. Lihat `audit_logs` + inbox email owner.

## Migrasi

- **053** (rusak, kolom salah) tetap di repo tapi fungsi `detect_ticket_enumerate()` sudah di-drop oleh **054**.
- **054** hanya drop fungsi lama; monitoring sepenuhnya di TypeScript (`lib/admin/security-monitor.ts`).
- Deployment order: push migrasi 054 dulu (`supabase db push`), lalu deploy kode.

## Rate Limit Counter Login Fail

`app/api/admin/auth/login/route.ts` mencatat `admin-login-fail:<ip>` saat password salah (sebelum return 401). Counter ini dibaca security monitor setiap 15 menit untuk deteksi login gagal spike.

## File Terkait

- `supabase/migrations/054_fix_security_monitor.sql`
- `lib/admin/security-monitor.ts` + `.test.ts`
- `lib/admin/security-alert-email.ts`
- `app/api/cron/security-monitor/route.ts`
- `.github/workflows/security-monitor.yml` (cron 15 menit; secret `CRON_SECRET` di Settings → Secrets → Actions)
- `app/api/admin/auth/login/route.ts` (counter fail)

## Changelog

- 2027-01-01: Rancangan awal (ganti enumerate monitor lama yang rusak), email via Resend, cron 15 menit.
