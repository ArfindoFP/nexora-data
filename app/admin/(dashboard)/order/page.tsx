import { redirect } from "next/navigation";

import { Pager } from "@/components/admin/pager";
import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { canCreateOrders } from "@/lib/admin/order-access";
import {
  orderListFilters,
  orderSortColumn,
  parseOrderListQuery,
} from "@/lib/admin/order-list";
import { requireStaffPage } from "@/lib/admin/guard";
import {
  ilikeFilter,
  listHref,
  pageWindow,
  rangeFor,
} from "@/lib/admin/list-params";
import type { Order } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { OrderManager } from "./order-manager";

export const instant = false;

export const metadata = { title: "Order Servis" };

type Context = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function OrdersPage({ searchParams }: Context) {
  const session = await requireStaffPage("orders");
  const params = await searchParams;
  const { state, status, sort } = parseOrderListQuery(params);
  const supabase = await createSupabaseServerClient();

  const term = state.search;
  // shortcut: pencocokan lintas tabel dibatasi 200 id per tabel; ganti ke RPC/trigram bila pelanggan/perangkat membesar.
  const [matchedCustomers, matchedDevices] = term
    ? await Promise.all([
        supabase
          .from("customers")
          .select("id")
          .or(`${ilikeFilter("full_name", term)},${ilikeFilter("phone", term)}`)
          .limit(200),
        supabase
          .from("devices")
          .select("id")
          .or(`${ilikeFilter("brand", term)},${ilikeFilter("model", term)}`)
          .limit(200),
      ])
    : [null, null];

  const customerEmbed =
    sort.key === "customer"
      ? "customer:customers!inner(full_name, phone)"
      : "customer:customers(full_name, phone)";
  const selectColumns = `*, ${customerEmbed}, device:devices(device_type, brand, model), technician:profiles!assigned_technician_id(full_name)`;

  let query = supabase
    .from("service_orders")
    .select(selectColumns, { count: "exact" });

  if (status === "pengajuan_batal") {
    query = query.not("cancel_requested_at", "is", null).neq("status", "batal");
  } else if (status !== "all") {
    query = query.eq("status", status);
  }

  if (term) {
    const customerIds = (matchedCustomers?.data ?? []).map((row) => row.id);
    const deviceIds = (matchedDevices?.data ?? []).map((row) => row.id);
    const parts = [
      ilikeFilter("ticket_number", term),
      ilikeFilter("complaint", term),
    ];
    if (customerIds.length > 0) {
      parts.push(`customer_id.in.(${customerIds.join(",")})`);
    }
    if (deviceIds.length > 0) {
      parts.push(`device_id.in.(${deviceIds.join(",")})`);
    }
    query = query.or(parts.join(","));
  }

  const { column, referencedTable } = orderSortColumn(sort.key);
  const ascending = sort.dir === "asc";
  query = query.order(
    column,
    referencedTable
      ? { ascending, referencedTable, nullsFirst: false }
      : { ascending },
  );
  query = query.order("id", { ascending });

  const { from, to } = rangeFor(state.page, state.pageSize);
  const [ordersResult, summaryResult] = await Promise.all([
    query.range(from, to),
    supabase.rpc("admin_order_summary"),
  ]);

  const orders = (ordersResult.data ?? []) as unknown as Order[];
  const total = ordersResult.count ?? 0;
  const win = pageWindow(state, total);
  const filters = orderListFilters(status, sort);

  if (win.page !== state.page) {
    redirect(listHref("/admin/order", state, filters, { page: win.page }));
  }

  const summary = (summaryResult.data ?? {}) as Partial<
    Record<"total" | "active" | "pending_approval" | "total_amount", number>
  >;
  const stats = {
    total: summary.total ?? total,
    active: summary.active ?? 0,
    pending_approval: summary.pending_approval ?? 0,
    total_amount: summary.total_amount ?? 0,
  };
  const clampedState = { ...state, page: win.page };

  return (
    <>
      <PageHeader
        title="Order Servis"
        description="Kelola tiket servis: catat keluhan, pilih perangkat, lalu pantau status dan riwayatnya."
      />
      <OrderManager
        orders={orders}
        stats={stats}
        state={clampedState}
        status={status}
        sort={sort}
        canDelete={can(session.permissions, "orders", "delete")}
        canCreate={canCreateOrders(session.role)}
      />
      <Pager
        path="/admin/order"
        state={clampedState}
        total={stats.total}
        filters={filters}
      />
    </>
  );
}
