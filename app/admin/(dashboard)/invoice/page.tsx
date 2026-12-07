import { LoadMore } from "@/components/admin/load-more";
import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { requireStaffPage } from "@/lib/admin/guard";
import { parseListLimit } from "@/lib/admin/list-limit";
import type { Invoice, OrderOption } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { InvoiceManager } from "./invoice-manager";

export const instant = false;

export const metadata = { title: "Invoice" };

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ batas?: string }>;
}) {
  const session = await requireStaffPage("invoices");
  const limit = parseListLimit((await searchParams).batas);
  const supabase = await createSupabaseServerClient();

  const [invoicesResult, ordersResult] = await Promise.all([
    supabase
      .from("invoices")
      .select(
        "*, order:service_orders(ticket_number, customer:customers(full_name))",
        { count: "exact" },
      )
      .order("issued_at", { ascending: false })
      .range(0, limit - 1),
    supabase
      .from("service_orders")
      .select("id, ticket_number, customer:customers(full_name)")
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  const invoices = (invoicesResult.data ?? []) as Invoice[];
  const invoicedOrderIds = new Set(invoices.map((invoice) => invoice.order_id));

  const availableOrders = (
    (ordersResult.data ?? []) as unknown as OrderOption[]
  ).filter((order) => !invoicedOrderIds.has(order.id));

  return (
    <>
      <PageHeader
        title="Invoice"
        description="Invoice draft dibuat otomatis saat order servis masuk. Lengkapi item, kirim, lalu catat pembayaran. Total dihitung otomatis oleh database."
      />
      <InvoiceManager
        invoices={invoices}
        total={invoicesResult.count ?? 0}
        availableOrders={availableOrders}
        canManage={can(session.permissions, "invoices", "manage")}
        canDelete={can(session.permissions, "invoices", "delete")}
      />
      <LoadMore
        shown={invoices.length}
        total={invoicesResult.count ?? 0}
        href={(next) => `/admin/invoice?batas=${next}`}
      />
    </>
  );
}
