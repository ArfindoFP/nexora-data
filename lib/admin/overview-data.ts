import type { SupabaseClient } from "@supabase/supabase-js";

import type { OverviewData } from "@/components/admin/overview-view";
import type { Invoice, Order, ServiceStatus, Sparepart, StaffRole } from "@/lib/admin/types";
import { dbErrorMessage } from "@/lib/supabase/http";

import { fetchAll, type PagedQuery } from "./fetch-all";
import {
  bookingStatusLabels,
  deviceTypeLabels,
  paymentMethodLabels,
  serviceStatusLabels,
} from "./format";
import {
  ACTIVE_ORDER_STATUSES,
  agingBuckets,
  conversionByMethod,
  countByBucket,
  funnelStages,
  halfDelta,
  isActiveOrderStatus,
  latePercent,
  overviewRoleAccess,
  sumByBucket,
  technicianLoad,
  topStockUsage,
  turnaroundDays,
} from "./overview";
import { resolvePeriod, type Period } from "./period";

const STATUS_COLORS: Record<string, string> = {
  masuk: "var(--color-dim)",
  diagnosa: "var(--color-electric)",
  menunggu_persetujuan: "var(--blk-warning)",
  dikerjakan: "var(--color-electric-soft)",
  menunggu_sparepart: "var(--blk-error)",
};

type OrderCreatedRow = {
  created_at: string;
  status: string;
  device: { device_type: string } | { device_type: string }[] | null;
};

type OrderCompletedRow = {
  created_at: string;
  completed_at: string | null;
  estimated_finish_at: string | null;
};

type PaymentRow = {
  amount: number;
  method: string;
  paid_at: string;
};

type BookingRow = {
  created_at: string;
  method: string;
  order_id: string | null;
  status: string;
};

type HistoryRow = {
  order_id: string;
  to_status: string;
  created_at: string;
  order: { created_at: string } | { created_at: string }[] | null;
};

type StockRow = {
  quantity: number;
  created_at: string;
  sparepart: { name: string; sku: string } | { name: string; sku: string }[] | null;
};

type ActiveOrderRow = {
  status: string;
  assigned_technician_id: string | null;
};

type UnpaidRow = {
  issued_at: string;
  total_amount: number;
  paid_amount: number;
};

function relation<T>(value: T | T[] | null): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function fetchRows<Row>(query: PagedQuery<unknown>): Promise<Row[]> {
  return fetchAll<unknown>(query).then((data) => data as Row[]);
}

function groupCount(
  values: string[],
  label: (value: string) => string,
): Array<{ label: string; value: number }> {
  const totals = new Map<string, number>();
  for (const value of values) {
    const key = label(value);
    totals.set(key, (totals.get(key) ?? 0) + 1);
  }
  return [...totals.entries()]
    .map(([key, value]) => ({ label: key, value }))
    .sort((a, b) => b.value - a.value);
}

export async function loadOverviewData(
  supabase: SupabaseClient,
  args: {
    session: { fullName: string; role: StaffRole };
    period: Period;
    now: Date;
  },
): Promise<OverviewData> {
  const { session, period, now } = args;
  const access = overviewRoleAccess(session.role);
  const funnelPeriod = resolvePeriod({ periode: "90" }, now);

  const paymentRowsPromise = access.ownerFinance
    ? fetchRows<PaymentRow>(
        supabase
          .from("payments")
          .select("amount, method, paid_at")
          .gte("paid_at", period.startIso)
          .lt("paid_at", period.endIso)
          .order("paid_at"),
      )
    : Promise.resolve([] as PaymentRow[]);
  const unpaidRowsPromise = access.invoices
    ? fetchRows<UnpaidRow>(
        supabase
          .from("invoices")
          .select("issued_at, total_amount, paid_amount")
          .eq("status", "terkirim")
          .order("issued_at"),
      )
    : Promise.resolve([] as UnpaidRow[]);
  const recentInvoicesPromise = access.invoices
    ? supabase
        .from("invoices")
        .select(
          "id, invoice_number, status, total_amount, paid_amount, issued_at, order:service_orders(ticket_number)",
        )
        .order("issued_at", { ascending: false })
        .limit(5)
    : Promise.resolve({ data: [] as unknown[], error: null });
  const pendingCancelPromise = access.cancelApprovals
    ? supabase
        .from("service_orders")
        .select("id", { count: "exact", head: true })
        .not("cancel_requested_at", "is", null)
        .neq("status", "batal")
    : Promise.resolve({ count: 0, error: null });

  const [
    activeRows,
    createdRows,
    completedRows,
    paymentRows,
    bookingRows,
    bookingStatusRows,
    historyRows,
    stockRows,
    profileRows,
    unpaidRows,
    testimonialCount,
    sparepartRows,
    recentOrdersResult,
    recentInvoicesResult,
    pendingCancelResult,
  ] = await Promise.all([
    fetchRows<ActiveOrderRow>(
      supabase
        .from("service_orders")
        .select("status, assigned_technician_id")
        .in("status", [...ACTIVE_ORDER_STATUSES])
        .order("created_at"),
    ),
    fetchRows<OrderCreatedRow>(
      supabase
        .from("service_orders")
        .select("created_at, status, device:devices(device_type)")
        .gte("created_at", period.startIso)
        .lt("created_at", period.endIso)
        .order("created_at"),
    ),
    fetchRows<OrderCompletedRow>(
      supabase
        .from("service_orders")
        .select("created_at, completed_at, estimated_finish_at")
        .not("completed_at", "is", null)
        .gte("completed_at", period.startIso)
        .lt("completed_at", period.endIso)
        .order("completed_at"),
    ),
    paymentRowsPromise,
    fetchRows<BookingRow>(
      supabase
        .from("service_bookings")
        .select("created_at, method, order_id, status")
        .gte("created_at", period.startIso)
        .lt("created_at", period.endIso)
        .order("created_at"),
    ),
    fetchRows<{ status: string }>(
      supabase.from("service_bookings").select("status").order("created_at"),
    ),
    fetchRows<HistoryRow>(
      supabase
        .from("service_status_history")
        .select("order_id, to_status, created_at, order:service_orders(created_at)")
        .gte("created_at", funnelPeriod.startIso)
        .order("created_at"),
    ),
    fetchRows<StockRow>(
      supabase
        .from("stock_movements")
        .select("quantity, created_at, sparepart:spareparts(name, sku)")
        .eq("movement_type", "keluar")
        .gte("created_at", period.startIso)
        .lt("created_at", period.endIso)
        .order("created_at"),
    ),
    fetchRows<{ id: string; full_name: string }>(
      supabase.from("profiles").select("id, full_name"),
    ),
    unpaidRowsPromise,
    supabase
      .from("testimonials")
      .select("id", { count: "exact", head: true })
      .eq("status", "menunggu"),
    fetchRows<Sparepart>(
      supabase
        .from("spareparts")
        .select("id, sku, name, stock_quantity, min_stock, is_active")
        .eq("is_active", true)
        .order("name"),
    ),
    supabase
      .from("service_orders")
      .select(
        "id, ticket_number, status, estimated_finish_at, customer:customers(full_name), device:devices(device_type, brand, model)",
      )
      .order("created_at", { ascending: false })
      .limit(5),
    recentInvoicesPromise,
    pendingCancelPromise,
  ]);

  const failed =
    testimonialCount.error ??
    recentOrdersResult.error ??
    recentInvoicesResult.error ??
    pendingCancelResult.error;
  if (failed) {
    throw new Error(
      dbErrorMessage({ message: failed.message, code: failed.code }) ??
        "Ringkasan dashboard gagal dimuat dari database. Muat ulang halaman lalu coba lagi.",
    );
  }

  const names = new Map(
    profileRows.map((profile) => [profile.id, profile.full_name]),
  );

  const unpaidRowsWithBalance = unpaidRows.filter(
    (invoice) => Number(invoice.total_amount) - Number(invoice.paid_amount) > 0,
  );
  const unpaidTotal = unpaidRowsWithBalance.reduce(
    (total, invoice) =>
      total + (Number(invoice.total_amount) - Number(invoice.paid_amount)),
    0,
  );
  const paidTotal = paymentRows.reduce(
    (total, payment) => total + Number(payment.amount),
    0,
  );

  const ordersTrend = countByBucket(
    createdRows.map((order) => order.created_at),
    period,
  );
  const activeOrdersTrend = countByBucket(
    createdRows
      .filter((order) => isActiveOrderStatus(order.status))
      .map((order) => order.created_at),
    period,
  );
  const activeOrderDelta = halfDelta(activeOrdersTrend);
  const bookingsTrend = countByBucket(
    bookingRows.map((booking) => booking.created_at),
    period,
  );
  const revenueTrend = sumByBucket(
    paymentRows.map((payment) => ({
      iso: payment.paid_at,
      value: Number(payment.amount),
    })),
    period,
  );

  const statusCounts = new Map<string, number>();
  for (const order of activeRows) {
    statusCounts.set(order.status, (statusCounts.get(order.status) ?? 0) + 1);
  }
  const statusBreakdown = ACTIVE_ORDER_STATUSES.filter((status) =>
    statusCounts.has(status),
  ).map((status) => ({
    label: serviceStatusLabels[status as ServiceStatus],
    value: statusCounts.get(status) ?? 0,
    color: STATUS_COLORS[status],
  }));

  const deviceMix = groupCount(
    createdRows.flatMap((order) => {
      const device = relation(order.device);
      return device ? [device.device_type] : [];
    }),
    (type) => deviceTypeLabels[type as keyof typeof deviceTypeLabels] ?? type,
  );

  const paymentMix = (() => {
    const totals = new Map<string, number>();
    for (const payment of paymentRows) {
      totals.set(payment.method, (totals.get(payment.method) ?? 0) + Number(payment.amount));
    }
    return [...totals.entries()]
      .map(([method, value]) => ({
        label: paymentMethodLabels[method as keyof typeof paymentMethodLabels] ?? method,
        value,
      }))
      .sort((a, b) => b.value - a.value);
  })();

  const bookingStatus = groupCount(
    bookingStatusRows.map((booking) => booking.status),
    (status) => bookingStatusLabels[status as keyof typeof bookingStatusLabels] ?? status,
  );

  const orderCreated = new Map<string, string>();
  for (const row of historyRows) {
    const order = relation(row.order);
    if (order) orderCreated.set(row.order_id, order.created_at);
  }

  const lowStock = sparepartRows
    .filter((item) => item.stock_quantity <= item.min_stock)
    .sort((a, b) => a.stock_quantity - b.stock_quantity)
    .slice(0, 5);

  const today = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(now);

  return {
    name: session.fullName.split(" ")[0] ?? "",
    today,
    activeOrders: activeRows.length,
    waitingApproval: statusCounts.get("menunggu_persetujuan") ?? 0,
    inProgress: statusCounts.get("dikerjakan") ?? 0,
    orderDelta: activeOrderDelta,
    pendingTestimonials: testimonialCount.count ?? 0,
    ordersTrend,
    activeOrdersTrend,
    bookingsTrend,
    turnaround: turnaroundDays(completedRows, period),
    latePercent: latePercent(completedRows, period),
    statusBreakdown,
    deviceMix,
    bookingStatus,
    technicianLoad: technicianLoad(activeRows, names),
    funnel: funnelStages(historyRows, orderCreated),
    stockUsage: topStockUsage(
      stockRows.flatMap((row) => {
        const sparepart = relation(row.sparepart);
        return sparepart ? [{ quantity: row.quantity, sparepart }] : [];
      }),
    ),
    conversion: conversionByMethod(bookingRows),
    lowStock,
    recentOrders: (recentOrdersResult.data ?? []) as unknown as Order[],
    recentInvoices: (recentInvoicesResult.data ?? []) as unknown as Invoice[],
    ...(access.invoices
      ? {
          unpaid: {
            count: unpaidRowsWithBalance.length,
            total: unpaidTotal,
          },
        }
      : {}),
    ...(access.ownerFinance
      ? {
          ownerFinance: {
            pendingCancel: pendingCancelResult.count ?? 0,
            paidTotal,
            paidDelta: halfDelta(revenueTrend),
            revenueTrend,
            paymentMix,
            aging: agingBuckets(unpaidRowsWithBalance, now),
          },
        }
      : {}),
  };
}
