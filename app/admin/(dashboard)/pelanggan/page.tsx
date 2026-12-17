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
import type { Customer } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { CustomerManager } from "./customer-manager";

export const instant = false;

export const metadata = { title: "Pelanggan" };

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireStaffPage("customers");
  const state = parseListState(await searchParams);
  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from("customers")
    .select("*", { count: "exact" });

  if (state.search) {
    const term = state.search;
    query = query.or(
      `${ilikeFilter("full_name", term)},${ilikeFilter("phone", term)}`,
    );
  }

  query = query
    .order("created_at", { ascending: false })
    .order("id", { ascending: true });

  const range = rangeFor(state.page, state.pageSize);
  const [customersResult, withEmailResult, withAddressResult, withoutEmailResult] =
    await Promise.all([
      query.range(range.from, range.to),
      supabase
        .from("customers")
        .select("id", { count: "exact", head: true })
        .not("email", "is", null),
      supabase
        .from("customers")
        .select("id", { count: "exact", head: true })
        .not("address", "is", null),
      supabase
        .from("customers")
        .select("id", { count: "exact", head: true })
        .is("email", null),
    ]);

  const customers = (customersResult.data ?? []) as Customer[];
  const total = customersResult.count ?? 0;
  const win = pageWindow(state, total);

  if (win.page !== state.page) {
    redirect(listHref("/admin/pelanggan", state, {}, { page: win.page }));
  }

  const stats = {
    total,
    withEmail: withEmailResult.count ?? 0,
    withAddress: withAddressResult.count ?? 0,
    withoutEmail: withoutEmailResult.count ?? 0,
  };
  const clampedState = { ...state, page: win.page };

  return (
    <>
      <PageHeader
        title="Pelanggan"
        description="Data kontak pelanggan. Nomor HP disimpan dalam format 0xxx dan dipakai untuk cek status servis."
      />
      <CustomerManager
        customers={customers}
        stats={stats}
        state={clampedState}
        canManage={can(session.permissions, "customers", "manage")}
        canDelete={can(session.permissions, "customers", "delete")}
      />
      <Pager
        path="/admin/pelanggan"
        state={clampedState}
        total={stats.total}
      />
    </>
  );
}
