import { LoadMore } from "@/components/admin/load-more";
import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { requireStaffPage } from "@/lib/admin/guard";
import { parseListLimit } from "@/lib/admin/list-limit";
import type { OrderOption, Warranty } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { WarrantyManager } from "./warranty-manager";

export const instant = false;

export const metadata = { title: "Garansi" };

export default async function WarrantiesPage({
  searchParams,
}: {
  searchParams: Promise<{ batas?: string }>;
}) {
  const session = await requireStaffPage("warranties");
  const limit = parseListLimit((await searchParams).batas);
  const supabase = await createSupabaseServerClient();

  const [warrantiesResult, ordersResult] = await Promise.all([
    supabase
      .from("service_warranties")
      .select(
        "*, order:service_orders(ticket_number, customer:customers(full_name))",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(0, limit - 1),
    supabase
      .from("service_orders")
      .select("id, ticket_number, customer:customers(full_name)")
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  const warranties = (warrantiesResult.data ?? []) as Warranty[];
  const warrantedOrderIds = new Set(
    warranties.map((warranty) => warranty.order_id),
  );

  const availableOrders = (
    (ordersResult.data ?? []) as unknown as OrderOption[]
  ).filter((order) => !warrantedOrderIds.has(order.id));

  return (
    <>
      <PageHeader
        title="Garansi"
        description="Catat masa garansi untuk order servis. Tanggal berakhir dihitung otomatis dari durasi hari."
      />
      <WarrantyManager
        warranties={warranties}
        total={warrantiesResult.count ?? 0}
        availableOrders={availableOrders}
        canManage={can(session.permissions, "warranties", "manage")}
        canDelete={can(session.permissions, "warranties", "delete")}
      />
      <LoadMore
        shown={warranties.length}
        total={warrantiesResult.count ?? 0}
        href={(next) => `/admin/garansi?batas=${next}`}
      />
    </>
  );
}
