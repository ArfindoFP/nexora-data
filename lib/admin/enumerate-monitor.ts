/**
 * Monitor ticket enumeration pattern dan log ke audit_logs jika suspicious.
 * Dijalankan via scheduled job (Vercel Cron atau Supabase cron).
 */

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

interface EnumeratePattern {
  ip: string;
  ticket_count: number;
  max_attempts: number;
  window_start: string;
  suspicious: boolean;
}

/**
 * Jalankan deteksi enumerate pattern dan log suspicious IP ke audit_logs.
 * Return jumlah suspicious IP yang ditemukan.
 */
export async function monitorTicketEnumerate(): Promise<number> {
  const supabase = createSupabaseAdminClient();

  // Query detect enumerate pattern
  const { data, error } = await supabase.rpc("detect_ticket_enumerate");

  if (error) {
    console.error("Failed to detect enumerate pattern:", error);
    return 0;
  }

  const patterns = data as EnumeratePattern[];
  const suspicious = patterns.filter((p) => p.suspicious);

  // Log suspicious IP ke audit_logs
  for (const pattern of suspicious) {
    await supabase.from("audit_logs").insert({
      table_name: "rate_limits",
      action: "enumerate_detected",
      record_id: null,
      actor_id: null, // system action
      actor_role: "system",
      changes: {
        ip: pattern.ip,
        ticket_count: pattern.ticket_count,
        max_attempts: pattern.max_attempts,
        window_start: pattern.window_start,
        severity: "high",
      },
      metadata: {
        alert: "Ticket enumeration pattern detected",
        recommendation:
          "Review IP in Vercel Firewall or block via Supabase RLS if confirmed malicious",
      },
    });
  }

  return suspicious.length;
}
