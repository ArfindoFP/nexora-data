import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CancellationReason } from "./types";

export type CancellationReportData = {
  total: number;
  totalOrders: number;
  untracked: number;
  byReason: Array<{ reason: CancellationReason | null; count: number }>;
  byStage: Array<{ stage: string; count: number }>;
  orders: Array<{
    ticketNumber: string;
    customerName: string | null;
    technicianName: string | null;
    cancellationReason: CancellationReason | null;
    cancellationNote: string | null;
    cancelledAt: string;
  }>;
};

export type CancellationTrendPoint = {
  month: string;
  count: number;
};

/**
 * Muat laporan pembatalan untuk bulan terpilih (format YYYY-MM).
 * Tanggal pembatalan diambil dari service_status_history.created_at saat
 * to_status='batal', fallback ke service_orders.updated_at bila tidak ada.
 */
export async function loadCancellationReport(
  month: string,
): Promise<{ ok: true; data: CancellationReportData } | { ok: false; error: string }> {
  const supabase = await createSupabaseServerClient();
  const monthStart = `${month}-01`;
  const nextMonth = new Date(monthStart);
  nextMonth.setMonth(nextMonth.getMonth() + 1);
  const monthEnd = nextMonth.toISOString().slice(0, 10);

  // Total order batal bulan ini dengan tanggal pembatalan dari riwayat
  const { data: cancelled, error: cancelledError } = await supabase
    .from("service_orders")
    .select(
      `
      id,
      ticket_number,
      cancellation_reason,
      cancellation_note,
      updated_at,
      customers!inner(full_name),
      profiles!assigned_technician_id(full_name),
      service_status_history!inner(created_at, from_status, to_status)
    `,
    )
    .eq("status", "batal")
    .eq("service_status_history.to_status", "batal")
    .gte("service_status_history.created_at", monthStart)
    .lt("service_status_history.created_at", monthEnd);

  if (cancelledError) {
    return { ok: false, error: cancelledError.message };
  }

  // Total semua order bulan ini (untuk porsi)
  const { count: totalOrders, error: totalError } = await supabase
    .from("service_orders")
    .select("id", { count: "exact", head: true })
    .gte("created_at", monthStart)
    .lt("created_at", monthEnd);

  if (totalError) {
    return { ok: false, error: totalError.message };
  }

  const cancelledOrders = cancelled ?? [];
  const untracked = cancelledOrders.filter(
    (order) => order.cancellation_reason === null,
  ).length;

  // Agregasi per alasan
  const reasonCounts = new Map<CancellationReason | null, number>();
  cancelledOrders.forEach((order) => {
    const reason = order.cancellation_reason as CancellationReason | null;
    reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
  });
  const byReason = Array.from(reasonCounts.entries()).map(([reason, count]) => ({
    reason,
    count,
  }));

  // Agregasi per tahap asal pembatalan
  const stageCounts = new Map<string, number>();
  cancelledOrders.forEach((order) => {
    const history = Array.isArray(order.service_status_history)
      ? order.service_status_history[0]
      : order.service_status_history;
    const fromStatus = history?.from_status ?? "unknown";
    stageCounts.set(fromStatus, (stageCounts.get(fromStatus) ?? 0) + 1);
  });
  const byStage = Array.from(stageCounts.entries()).map(([stage, count]) => ({
    stage,
    count,
  }));

  // List order batal
  const orders = cancelledOrders.map((order) => {
    const historyArray = Array.isArray(order.service_status_history)
      ? order.service_status_history
      : [order.service_status_history];
    // Ambil riwayat to_status='batal' terbaru kalau ada lebih dari satu
    const history = historyArray
      .filter((h) => h.to_status === "batal")
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
    const customer = Array.isArray(order.customers) ? order.customers[0] : order.customers;
    const technician = Array.isArray(order.profiles) ? order.profiles[0] : order.profiles;
    return {
      ticketNumber: order.ticket_number,
      customerName: customer?.full_name ?? null,
      technicianName: technician?.full_name ?? null,
      cancellationReason: order.cancellation_reason as CancellationReason | null,
      cancellationNote: order.cancellation_note,
      cancelledAt: history?.created_at ?? order.updated_at,
    };
  });

  // Urutkan menurun berdasarkan tanggal pembatalan
  orders.sort((a, b) => new Date(b.cancelledAt).getTime() - new Date(a.cancelledAt).getTime());

  return {
    ok: true,
    data: {
      total: cancelledOrders.length,
      totalOrders: totalOrders ?? 0,
      untracked,
      byReason,
      byStage,
      orders,
    },
  };
}

/**
 * Muat tren pembatalan 12 bulan terakhir dari bulan ini.
 * Hitung per bulan dari service_status_history.created_at saat to_status='batal'.
 */
export async function loadCancellationTrend(): Promise<
  { ok: true; data: CancellationTrendPoint[] } | { ok: false; error: string }
> {
  const supabase = await createSupabaseServerClient();
  const now = new Date();
  const startDate = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const startMonth = startDate.toISOString().slice(0, 7);

  const { data, error } = await supabase.rpc("get_cancellation_trend", {
    p_start_month: startMonth,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  return {
    ok: true,
    data:
      (data as Array<{ month: string; count: number }> | null)?.map((row) => ({
        month: row.month,
        count: row.count,
      })) ?? [],
  };
}
