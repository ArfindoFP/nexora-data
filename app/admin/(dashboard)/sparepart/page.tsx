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
import type {
  OrderOption,
  Sparepart,
  SparepartCategory,
  StockMovement,
} from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSparepartCostMap } from "@/lib/supabase/sparepart-costs";

import { SparepartManager } from "./sparepart-manager";

export const instant = false;

export const metadata = { title: "Sparepart" };

type SparepartStatusFilter = "all" | "active" | "inactive";

function parseStatusFilter(
  raw: string | string[] | undefined,
): SparepartStatusFilter {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "active" || value === "inactive" ? value : "all";
}

export default async function SparepartsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireStaffPage("spareparts");
  const params = await searchParams;
  const state = parseListState(params);
  const statusFilter = parseStatusFilter(params.status);
  const supabase = await createSupabaseServerClient();

  let query = supabase.from("spareparts").select("*", { count: "exact" });

  if (statusFilter === "active") query = query.eq("is_active", true);
  if (statusFilter === "inactive") query = query.eq("is_active", false);
  if (state.search) {
    query = query.or(
      ["sku", "name", "category"]
        .map((column) => ilikeFilter(column, state.search))
        .join(","),
    );
  }

  query = query
    .order("name", { ascending: true })
    .order("id", { ascending: true });

  const range = rangeFor(state.page, state.pageSize);

  const [
    sparepartsResult,
    movementsResult,
    ordersResult,
    categoriesResult,
    summaryResult,
  ] = await Promise.all([
    query.range(range.from, range.to),
    supabase
      .from("stock_movements")
      .select(
        "*, staff:profiles(full_name), sparepart:spareparts(name, sku), order:service_orders(ticket_number)",
      )
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("service_orders")
      .select("id, ticket_number")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("sparepart_categories")
      .select("id, name, code")
      .order("name", { ascending: true }),
    supabase.rpc("admin_sparepart_summary"),
  ]);

  const spareparts = (sparepartsResult.data ?? []) as Sparepart[];
  const categories = (categoriesResult.data ?? []) as SparepartCategory[];
  const total = sparepartsResult.count ?? 0;
  const win = pageWindow(state, total);
  const filters = {
    status: statusFilter === "all" ? undefined : statusFilter,
  };
  if (win.page !== state.page) {
    redirect(listHref("/admin/sparepart", state, filters, { page: win.page }));
  }
  const clampedState = { ...state, page: win.page };

  const summary = (summaryResult.data ?? {}) as Partial<
    Record<"total" | "active" | "low_stock" | "total_units" | "stock_value", number>
  >;
  const stats = {
    active: Number(summary.active ?? 0),
    lowStock: Number(summary.low_stock ?? 0),
    totalUnits: Number(summary.total_units ?? 0),
    stockValue: Number(summary.stock_value ?? 0),
  };

  const canSeeCost = session.permissions.spareparts.viewCost;

  if (canSeeCost) {
    const costs = await getSparepartCostMap(
      supabase,
      spareparts.map((sparepart) => sparepart.id),
    );
    spareparts.forEach((sparepart) => {
      sparepart.cost_price = costs.get(sparepart.id) ?? 0;
    });
  }

  return (
    <>
      <PageHeader
        title="Sparepart"
        description="Kelola katalog sparepart dan catat pergerakan stok. Stok hanya berubah lewat buku stok, bukan diedit langsung."
      />
      <SparepartManager
        spareparts={spareparts}
        movements={(movementsResult.data ?? []) as StockMovement[]}
        orders={(ordersResult.data ?? []) as OrderOption[]}
        categories={categories}
        stats={stats}
        state={clampedState}
        statusFilter={statusFilter}
        canManage={can(session.permissions, "spareparts", "manage")}
        canDelete={can(session.permissions, "spareparts", "delete")}
        canSeeCost={canSeeCost}
      />
      <Pager
        path="/admin/sparepart"
        state={clampedState}
        total={total}
        filters={filters}
      />
    </>
  );
}
