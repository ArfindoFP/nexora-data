/**
 * Cron endpoint: pantau rate_limits, insert alert ke audit_logs, kirim email.
 * Jadwal: tiap 15 menit (GitHub Actions: .github/workflows/security-monitor.yml).
 * Proteksi: CRON_SECRET (generate di env: node -e "console.log('nx_cron_'+require('crypto').randomBytes(32).toString('base64url'))").
 */

import { NextRequest } from "next/server";

import { sendSecurityAlertEmail } from "@/lib/admin/security-alert-email";
import { alertLabel, detectSuspicious } from "@/lib/admin/security-monitor";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { jsonError, jsonOk } from "@/lib/supabase/http";

const DEDUP_WINDOW_MINUTES = 15;

export async function GET(request: NextRequest) {
  // proteksi cron secret
  const authHeader = request.headers.get("authorization");
  const expectedSecret = process.env.CRON_SECRET;

  if (!expectedSecret) {
    return jsonError("CRON_SECRET tidak diisi di env", 500);
  }

  if (authHeader !== `Bearer ${expectedSecret}`) {
    return jsonError("Unauthorized: invalid CRON_SECRET", 401);
  }

  const supabase = createSupabaseAdminClient();

  // ambil rate_limits yang masih berlaku
  const { data: rows, error: fetchError } = await supabase
    .from("rate_limits")
    .select("key, count, reset_at")
    .gt("reset_at", new Date().toISOString());

  if (fetchError) {
    return jsonError("Gagal ambil rate_limits", 500);
  }

  const rateLimits = (rows ?? []).map((r) => ({
    key: r.key,
    count: r.count,
    reset_at: new Date(r.reset_at),
  }));

  const alerts = detectSuspicious(rateLimits);

  if (alerts.length === 0) {
    return jsonOk({ message: "Tidak ada aktivitas mencurigakan", checked: rateLimits.length });
  }

  // cek duplikat: apakah alert type + key sudah ada dalam DEDUP_WINDOW_MINUTES terakhir
  const dedupStart = new Date(Date.now() - DEDUP_WINDOW_MINUTES * 60_000).toISOString();
  const { data: existing } = await supabase
    .from("audit_logs")
    .select("id, metadata")
    .eq("action", "security.alert")
    .gte("created_at", dedupStart);

  const existingSet = new Set(
    (existing ?? []).map(
      (log) => `${(log.metadata as { type?: string })?.type ?? ""}:${(log.metadata as { key?: string })?.key ?? ""}`,
    ),
  );

  const newAlerts = alerts.filter(
    (a) => !existingSet.has(`${a.type}:${a.key}`),
  );

  if (newAlerts.length === 0) {
    return jsonOk({ message: "Semua alert sudah tercatat (duplikat)", alerts: alerts.length });
  }

  // insert alert ke audit_logs
  const insertRows = newAlerts.map((alert) => ({
    actor_id: null, // system
    action: "security.alert",
    entity: "rate_limits",
    entity_id: alert.key,
    metadata: {
      type: alert.type,
      key: alert.key,
      count: alert.count,
      ip: alert.ip,
      severity: alert.severity,
      label: alertLabel(alert.type),
    },
  }));

  const { error: insertError } = await supabase
    .from("audit_logs")
    .insert(insertRows);

  if (insertError) {
    return jsonError("Gagal insert audit_logs", 500);
  }

  // kirim email per alert baru
  const emailResults = await Promise.allSettled(
    newAlerts.map((alert) => sendSecurityAlertEmail(alert)),
  );

  const emailSent = emailResults.filter((r) => r.status === "fulfilled" && r.value.ok).length;

  return jsonOk({
    message: `${newAlerts.length} alert baru tercatat`,
    newAlerts: newAlerts.length,
    emailSent,
    duplicates: alerts.length - newAlerts.length,
  });
}
