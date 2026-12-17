import { redirect } from "next/navigation";

import { Pager } from "@/components/admin/pager";
import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { invoiceStatusLabels } from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import {
  ilikeFilter,
  listHref,
  pageWindow,
  parseListState,
  rangeFor,
} from "@/lib/admin/list-params";
import type { Invoice, InvoiceStatus } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { InvoiceManager } from "./invoice-manager";

export const instant = false;

export const metadata = { title: "Invoice" };

type Context = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function parseStatus(
  raw: string | string[] | undefined,
): "all" | InvoiceStatus {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && value in invoiceStatusLabels
    ? (value as InvoiceStatus)
    : "all";
}

export default async function InvoicesPage({ searchParams }: Context) {
  const session = await requireStaffPage("invoices");
  const params = await searchParams;
  const state = parseListState(params);
  const statusFilter = parseStatus(params.status);
  const term = state.search;
  const supabase = await createSupabaseServerClient();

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
    .from("invoices")
    .select("*, order:service_orders(ticket_number, customer:customers(full_name))", {
      count: "exact",
    });

  if (statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }

  if (term) {
    const parts = [ilikeFilter("invoice_number", term)];
    if (orderIds.length > 0) {
      parts.push(`order_id.in.(${orderIds.join(",")})`);
    }
    query = query.or(parts.join(","));
  }

  query = query
    .order("issued_at", { ascending: false })
    .order("id", { ascending: false });

  const range = rangeFor(state.page, state.pageSize);
  const [invoicesResult, summaryResult] = await Promise.all([
    query.range(range.from, range.to),
    supabase.rpc("admin_invoice_summary"),
  ]);

  const invoices = (invoicesResult.data ?? []) as Invoice[];
  const total = invoicesResult.count ?? 0;
  const win = pageWindow(state, total);
  const filters = {
    status: statusFilter === "all" ? undefined : statusFilter,
  };

  if (win.page !== state.page) {
    redirect(listHref("/admin/invoice", state, filters, { page: win.page }));
  }

  const summary = (summaryResult.data ?? {}) as Partial<
    Record<"total" | "draft" | "unpaid" | "outstanding", number>
  >;
  const stats = {
    total: summary.total ?? total,
    draft: summary.draft ?? 0,
    unpaid: summary.unpaid ?? 0,
    outstanding: summary.outstanding ?? 0,
  };
  const clampedState = { ...state, page: win.page };

  return (
    <>
      <PageHeader
        title="Invoice"
        description="Invoice draft dibuat otomatis saat order servis masuk. Lengkapi item, kirim, lalu catat pembayaran. Total dihitung otomatis oleh database."
      />
      <InvoiceManager
        invoices={invoices}
        stats={stats}
        state={clampedState}
        statusFilter={statusFilter}
        canManage={can(session.permissions, "invoices", "manage")}
        canDelete={can(session.permissions, "invoices", "delete")}
      />
      <Pager
        path="/admin/invoice"
        state={clampedState}
        total={stats.total}
        filters={filters}
      />
    </>
  );
}
