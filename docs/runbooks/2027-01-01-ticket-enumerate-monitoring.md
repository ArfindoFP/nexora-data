# Ticket Enumeration Monitoring

**Status:** Implemented (SEC-002 Opsi 1)  
**Created:** 2027-01-01  
**Purpose:** Deteksi enumerate attack pattern (IP coba >20 distinct tickets/hour)

---

## Komponen

### 1. SQL Function (`supabase/migrations/053_monitor_ticket_enumerate.sql`)
```sql
SELECT * FROM detect_ticket_enumerate();
```
Return IP dengan >5 distinct tickets dalam 1 jam terakhir, flag `suspicious = true` jika >20 tickets.

### 2. Monitor Helper (`lib/admin/enumerate-monitor.ts`)
`monitorTicketEnumerate()` — query RPC, log suspicious IP ke `audit_logs` dengan severity `high`.

### 3. Cron Job (`app/api/cron/enumerate-monitor/route.ts`)
Endpoint protected dengan `CRON_SECRET`, dijalankan Vercel Cron setiap 1 jam.

### 4. Vercel Cron Config (`vercel.json`)
```json
{
  "crons": [
    { "path": "/api/cron/enumerate-monitor", "schedule": "0 * * * *" }
  ]
}
```

---

## Setup

### Environment Variable
Tambahkan `CRON_SECRET` di Vercel dashboard atau `.env.local`:
```bash
# Generate random 32-char string
openssl rand -base64 32

# Add to Vercel env
vercel env add CRON_SECRET production
```

Atau via Vercel dashboard: **Settings → Environment Variables → Add**
- Key: `CRON_SECRET`
- Value: `<random-32-char-string>`
- Environment: Production (+ Preview jika mau test di staging)

### Deployment
1. Push migrasi `053_monitor_ticket_enumerate.sql` ke Supabase:
   ```bash
   supabase db push
   ```
2. Deploy aplikasi dengan `vercel.json` cron config:
   ```bash
   git add vercel.json app/api/cron/enumerate-monitor/route.ts lib/admin/enumerate-monitor.ts supabase/migrations/053_monitor_ticket_enumerate.sql
   git commit -m "feat(security): add ticket enumerate monitoring (SEC-002)"
   git push origin main
   ```
3. Vercel otomatis setup cron setelah deployment.

### Verifikasi
1. Cek Vercel dashboard: **Project → Settings → Cron Jobs** — harus ada 1 cron aktif.
2. Test manual (lokal):
   ```bash
   curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/enumerate-monitor
   ```
   Expected response:
   ```json
   { "ok": true, "suspicious_ips": 0, "checked_at": "2027-01-01T..." }
   ```

---

## Monitoring Alert

### Dimana alert muncul?
Suspicious IP dicatat di tabel `audit_logs`:
```sql
SELECT * FROM audit_logs 
WHERE action = 'enumerate_detected' 
ORDER BY created_at DESC;
```

### Dashboard Admin
Alert bisa ditambahkan di `/admin/laporan` atau `/admin/analitik` dengan query:
```ts
const { data: alerts } = await supabase
  .from("audit_logs")
  .select("*")
  .eq("action", "enumerate_detected")
  .order("created_at", { ascending: false })
  .limit(10);
```

### Telegram Alert (Optional)
Jika mau notifikasi realtime ke owner, tambahkan helper Telegram di `monitorTicketEnumerate()`:
```ts
import { sendTelegramMessage } from "@/lib/telegram/client";

// Setelah log suspicious IP
if (suspicious.length > 0) {
  await sendTelegramMessage(
    process.env.TELEGRAM_OWNER_CHAT_ID!,
    `🚨 Ticket enumerate detected!\n${suspicious.length} suspicious IP(s) in last hour.\nCheck audit logs for details.`
  );
}
```

---

## Response Playbook

### 1. Cek Alert di Audit Logs
```sql
SELECT 
  created_at,
  changes->>'ip' AS ip,
  changes->>'ticket_count' AS ticket_count,
  changes->>'window_start' AS window_start
FROM audit_logs
WHERE action = 'enumerate_detected'
  AND created_at > NOW() - INTERVAL '24 hours'
ORDER BY created_at DESC;
```

### 2. Investigasi IP Suspicious
Query detail aktivitas IP:
```sql
SELECT 
  ip,
  identifier AS ticket_checked,
  attempts_used,
  window_start,
  window_end
FROM rate_limits
WHERE ip = '<IP_FROM_ALERT>'
  AND endpoint = '/api/public/service-status'
  AND window_start > NOW() - INTERVAL '24 hours'
ORDER BY window_start DESC
LIMIT 50;
```

### 3. Confirm Malicious atau False Positive
**False positive:** IP coba beberapa tiket legitimate (misal customer lupa nomor, coba 3-5 kali).  
**Malicious:** IP coba puluhan tiket berbeda secara sequential/automated.

### 4. Aksi Jika Confirmed Malicious

#### Opsi A: Block di Vercel Firewall (Recommended)
1. Buka Vercel dashboard: **Project → Firewall → IP Rules**
2. Add IP ke blocklist
3. Effect: semua request dari IP ditolak sebelum hit server

#### Opsi B: Block via Supabase RLS (Temporary)
Tambahkan policy temporary di `rate_limits`:
```sql
-- Migrasi temporary atau manual execute
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

CREATE POLICY block_malicious_ip ON rate_limits
FOR SELECT USING (ip != '<MALICIOUS_IP>');
```
**Catatan:** Ini tidak efektif karena RLS hanya protect query, bukan prevent request masuk. Pakai Vercel Firewall lebih baik.

#### Opsi C: No Action (Monitor Only)
Jika enumerate tidak berhasil (semua rate limited) dan tidak ada serangan lanjutan, cukup monitor alert tanpa block.

---

## Threshold Tuning

### Current Threshold
- **Suspicious:** >20 distinct tickets/IP/hour
- **Report:** >5 distinct tickets/IP/hour (untuk visibility)

### Jika Terlalu Sensitif (Banyak False Positive)
Naikkan threshold di `053_monitor_ticket_enumerate.sql`:
```sql
COUNT(DISTINCT rl.identifier) > 30 AS suspicious  -- from 20 to 30
```
Lalu push migrasi perubahan.

### Jika Terlalu Lambat Deteksi
Turunkan threshold atau ubah schedule cron jadi 30 menit:
```json
{ "schedule": "*/30 * * * *" }  // every 30 min
```

---

## Maintenance

### Disable Monitoring (If Needed)
1. Comment cron di `vercel.json`:
   ```json
   {
     "crons": []
   }
   ```
2. Redeploy. Vercel otomatis hapus cron job.

### Query Manual (Tanpa Cron)
Jalankan langsung di Supabase SQL Editor:
```sql
SELECT * FROM detect_ticket_enumerate() WHERE suspicious = true;
```

---

## Cost & Performance

- **SQL query:** ~10-50ms (index di `rate_limits.ip`, `endpoint`, `window_start`)
- **Cron frequency:** 1x/hour = 720 invocations/month (gratis di Vercel Hobby/Pro)
- **Audit log storage:** ~1 KB per alert × ~10 alerts/month = negligible
- **Impact:** zero impact ke user; monitoring jalan di background

---

**Prepared by:** Audit Agent (ponytail mode)  
**Status:** Ready to deploy — tunggu push migrasi + `CRON_SECRET` setup
