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
import type { Device, DeviceType } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { DeviceManager } from "./device-manager";

export const instant = false;

export const metadata = { title: "Perangkat" };

const DEVICE_TYPES: readonly DeviceType[] = ["hp", "laptop", "pc", "printer"];

function parseType(raw: string | string[] | undefined): "all" | DeviceType {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (DEVICE_TYPES as readonly string[]).includes(value ?? "")
    ? (value as DeviceType)
    : "all";
}

export default async function DevicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireStaffPage("devices");
  const params = await searchParams;
  const state = parseListState(params);
  const typeFilter = parseType(params.tipe);
  const term = state.search;
  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from("devices")
    .select("*, customer:customers(full_name, phone)", { count: "exact" });

  if (typeFilter !== "all") {
    query = query.eq("device_type", typeFilter);
  }

  if (term) {
    // shortcut: id pencocokan dibatasi 200 per tabel; ganti dengan RPC/trigram bila data pelanggan membesar.
    const customersResult = await supabase
      .from("customers")
      .select("id")
      .or(ilikeFilter("full_name", term))
      .limit(200);
    const customerIds = (customersResult.data ?? []).map((row) => row.id);
    const parts = [
      ilikeFilter("brand", term),
      ilikeFilter("model", term),
      ilikeFilter("serial_number", term),
    ];
    if (customerIds.length > 0) {
      parts.push(`customer_id.in.(${customerIds.join(",")})`);
    }
    query = query.or(parts.join(","));
  }

  query = query
    .order("created_at", { ascending: false })
    .order("id", { ascending: true });

  const range = rangeFor(state.page, state.pageSize);
  const [devicesResult, summaryResult] = await Promise.all([
    query.range(range.from, range.to),
    supabase.rpc("admin_device_summary"),
  ]);

  const devices = (devicesResult.data ?? []) as Device[];
  const total = devicesResult.count ?? 0;
  const win = pageWindow(state, total);
  const filters = { tipe: typeFilter === "all" ? undefined : typeFilter };

  if (win.page !== state.page) {
    redirect(listHref("/admin/perangkat", state, filters, { page: win.page }));
  }

  const summary = (summaryResult.data ?? {}) as Partial<
    Record<"total" | "with_serial" | "without_serial" | "unique_customers", number>
  >;
  const stats = {
    total: summary.total ?? total,
    with_serial: summary.with_serial ?? 0,
    without_serial: summary.without_serial ?? 0,
    unique_customers: summary.unique_customers ?? 0,
  };
  const clampedState = { ...state, page: win.page };

  return (
    <>
      <PageHeader
        title="Perangkat"
        description="Perangkat milik pelanggan. Satu perangkat bisa dipakai untuk beberapa order servis."
      />
      <DeviceManager
        devices={devices}
        stats={stats}
        state={clampedState}
        typeFilter={typeFilter}
        canManage={can(session.permissions, "devices", "manage")}
        canDelete={can(session.permissions, "devices", "delete")}
      />
      <Pager
        path="/admin/perangkat"
        state={clampedState}
        total={stats.total}
        filters={filters}
      />
    </>
  );
}
