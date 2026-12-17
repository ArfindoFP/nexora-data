import { redirect } from "next/navigation";

import { Pager } from "@/components/admin/pager";
import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { requireStaffPage } from "@/lib/admin/guard";
import {
  ilikeFilter,
  listHref,
  pageWindow,
  parseListState,
  rangeFor,
} from "@/lib/admin/list-params";
import type { Warranty } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { WarrantyManager } from "./warranty-manager";

export const instant = false;

export const metadata = { title: "Garansi" };

type WarrantyFilter = "all" | "active" | "expired";

function parseStatus(
  raw: string | string[] | undefined,
): WarrantyFilter {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "active" || value === "expired" ? value : "all";
}

export default async function WarrantiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireStaffPage("warranties");
  const params = await searchParams;
  const state = parseListState(params);
  const statusFilter = parseStatus(params.status);
  const term = state.search;
  const supabase = await createSupabaseServerClient();
  const nowIso = new Date().toISOString();

  let orderIds: string[] = [];
  if (term) {
    // shortcut: id pencocokan dibatasi 200 per tabel; ganti dengan RPC/trigram bila data pelanggan/order membesar.
    const [customersResult, ticketResult] = await Promise.all([
      supabase
        .from("customers")
        .select("id")
        .or(ilikeFilter("full_name", term))
        .limit(200),
      supabase
        .from("service_orders")
        .select("id")
        .or(ilikeFilter("ticket_number", term))
        .limit(200),
    ]);
    const customerIds = (customersResult.data ?? []).map((row) => row.id);
    let customerOrderIds: string[] = [];
    if (customerIds.length > 0) {
      const { data } = await supabase
        .from("service_orders")
        .select("id")
        .in("customer_id", customerIds)
        .limit(200);
      customerOrderIds = (data ?? []).map((row) => row.id);
    }
    orderIds = [
      ...new Set([
        ...customerOrderIds,
        ...(ticketResult.data ?? []).map((row) => row.id),
      ]),
    ];
  }

  let query = supabase
    .from("service_warranties")
    .select(
      "*, order:service_orders(ticket_number, customer:customers(full_name))",
      { count: "exact" },
    );

  if (statusFilter === "active") {
    query = query.gt("expires_at", nowIso);
  } else if (statusFilter === "expired") {
    query = query.lte("expires_at", nowIso);
  }

  if (term) {
    const parts: string[] = [];
    if (orderIds.length > 0) {
      parts.push(`order_id.in.(${orderIds.join(",")})`);
    }
    parts.push(ilikeFilter("terms", term));
    query = query.or(parts.join(","));
  }

  query = query
    .order("created_at", { ascending: false })
    .order("id", { ascending: true });

  const range = rangeFor(state.page, state.pageSize);
  const [warrantiesResult, summaryResult] = await Promise.all([
    query.range(range.from, range.to),
    supabase.rpc("admin_warranty_summary"),
  ]);

  const warranties = (warrantiesResult.data ?? []) as Warranty[];
  const total = warrantiesResult.count ?? 0;
  const win = pageWindow(state, total);
  const filters = {
    status: statusFilter === "all" ? undefined : statusFilter,
  };

  if (win.page !== state.page) {
    redirect(listHref("/admin/garansi", state, filters, { page: win.page }));
  }

  const summary = (summaryResult.data ?? {}) as Partial<
    Record<"total" | "active" | "expired" | "without_warranty", number>
  >;
  const stats = {
    total: summary.total ?? total,
    active: summary.active ?? 0,
    expired: summary.expired ?? 0,
    without_warranty: summary.without_warranty ?? 0,
  };
  const clampedState = { ...state, page: win.page };

  return (
    <>
      <PageHeader
        title="Garansi"
        description="Catat masa garansi untuk order servis. Tanggal berakhir dihitung otomatis dari durasi hari."
      />
      <WarrantyManager
        warranties={warranties}
        stats={stats}
        state={clampedState}
        statusFilter={statusFilter}
        canManage={can(session.permissions, "warranties", "manage")}
        canDelete={can(session.permissions, "warranties", "delete")}
      />
      <Pager
        path="/admin/garansi"
        state={clampedState}
        total={stats.total}
        filters={filters}
      />
    </>
  );
}
