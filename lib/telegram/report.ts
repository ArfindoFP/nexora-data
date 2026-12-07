/**
 * Logika status laporan yang boleh dikirim bot.
 * Mengikuti ORDER_FLOW tapi tanpa status terlarang (diambil, batal, menunggu_persetujuan).
 */

import type { ServiceStatus } from "@/lib/admin/types";
import { nextOrderStatuses } from "@/lib/admin/status-flow";

/** Status yang boleh dilaporkan teknisi lewat bot. */
export function allowedReportStatuses(current: ServiceStatus): ServiceStatus[] {
  const next = nextOrderStatuses(current);
  const forbidden = new Set<ServiceStatus>(["diambil", "batal", "menunggu_persetujuan"]);
  return next.filter((s) => !forbidden.has(s));
}

/** Format callback data untuk inline keyboard. */
export function callbackData(
  kind: "order" | "status",
  orderId: string,
  status?: ServiceStatus,
): string {
  if (kind === "order") return `o:${orderId}`;
  if (kind === "status") return `s:${orderId}:${status!}`;
  return "";
}

/** Parse callback data, validasi uuid & status. */
export function parseCallback(
  data: string,
): { kind: "order"; orderId: string } | { kind: "status"; orderId: string; status: ServiceStatus } | null {
  if (!data) return null;

  // o:<uuid>
  const orderMatch = data.match(/^o:([0-9a-f-]{36})$/i);
  if (orderMatch) return { kind: "order", orderId: orderMatch[1] };

  // s:<uuid>:<status>
  const statusMatch = data.match(/^s:([0-9a-f-]{36}):(.+)$/i);
  if (statusMatch) {
    const orderId = statusMatch[1];
    const status = statusMatch[2] as ServiceStatus;
    const validStatuses: ServiceStatus[] = [
      "masuk",
      "diagnosa",
      "menunggu_persetujuan",
      "dikerjakan",
      "menunggu_sparepart",
      "selesai",
      "diambil",
      "batal",
    ];
    if (validStatuses.includes(status)) {
      return { kind: "status", orderId, status };
    }
  }
  return null;
}