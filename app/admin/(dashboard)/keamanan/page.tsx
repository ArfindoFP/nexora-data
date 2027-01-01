import { ChevronRight } from "lucide-react";

import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  StatStrip,
} from "@/components/admin/ui";
import { SecurityAlertsRealtime } from "@/components/admin/security-alerts-realtime";
import { requireOwnerPage } from "@/lib/admin/guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instant = false;
export const metadata = { title: "Keamanan" };

type Alert = {
  created_at: string;
  entity_id: string;
  metadata: {
    label: string;
    count: number;
    window_minutes: number;
  };
};

export default async function SecurityPage() {
  await requireOwnerPage();
  const supabase = await createSupabaseServerClient();

  const { data: alerts } = await supabase
    .from("audit_logs")
    .select("created_at, entity_id, metadata")
    .eq("action", "security.alert")
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<Alert[]>();

  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const alerts24h = alerts?.filter(
    (a) => new Date(a.created_at) >= oneDayAgo,
  ).length ?? 0;
  const alerts7d = alerts?.filter(
    (a) => new Date(a.created_at) >= oneWeekAgo,
  ).length ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Khusus owner"
        title="Keamanan"
        description="Pantau penyalahgunaan sistem: brute force, spam, enumerate. Alert terkirim realtime via email dan di sini."
      />

      <div className="mb-6 flex items-center justify-between gap-4">
        <StatStrip
          items={[
            { label: "Alert 24 jam", value: String(alerts24h) },
            { label: "Alert 7 hari", value: String(alerts7d) },
            { label: "Total alert", value: String(alerts?.length ?? 0) },
          ]}
        />
        <SecurityAlertsRealtime />
      </div>

      <Card>
        {!alerts || alerts.length === 0 ? (
          <EmptyState
            title="Belum ada alert keamanan"
            description="Sistem monitoring berjalan setiap 15 menit. Alert akan muncul di sini saat terdeteksi penyalahgunaan."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-blk-line text-left">
                <tr>
                  <th className="px-3 py-3 font-medium">Waktu</th>
                  <th className="px-3 py-3 font-medium">Jenis</th>
                  <th className="px-3 py-3 font-medium">IP/Key</th>
                  <th className="px-3 py-3 font-medium text-right">
                    Percobaan
                  </th>
                  <th className="px-3 py-3 font-medium">Severity</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((alert, idx) => {
                  const severity = getSeverity(alert.metadata.label);
                  return (
                    <tr
                      key={idx}
                      className="border-b border-blk-line/50 last:border-0 hover:bg-blk-bg-tertiary/30"
                    >
                      <td className="px-3 py-3 text-blk-text-secondary">
                        {formatWib(alert.created_at)}
                      </td>
                      <td className="px-3 py-3">{alert.metadata.label}</td>
                      <td className="px-3 py-3 font-mono text-xs text-blk-text-secondary">
                        {alert.entity_id}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {alert.metadata.count}×
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={severity}>{severity}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

function formatWib(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getSeverity(label: string): "neutral" | "amber" | "red" | "green" {
  if (label.includes("brute force") || label.includes("login gagal"))
    return "red";
  if (label.includes("enumerate") || label.includes("spam")) return "amber";
  return "neutral";
}
