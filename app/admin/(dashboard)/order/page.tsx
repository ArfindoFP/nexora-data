import { LoadMore } from "@/components/admin/load-more";
import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { canCreateOrders } from "@/lib/admin/order-access";
import { requireStaffPage } from "@/lib/admin/guard";
import { parseListLimit } from "@/lib/admin/list-limit";
import type { CustomerOption, Device, Order } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { OrderManager } from "./order-manager";

export const instant = false;

export const metadata = { title: "Order Servis" };

type Context = { searchParams: Promise<{ filter?: string; batas?: string }> };

export default async function OrdersPage({ searchParams }: Context) {
  const session = await requireStaffPage("orders");
  const params = await searchParams;
  const limit = parseListLimit(params.batas);
  const supabase = await createSupabaseServerClient();

  const [ordersResult, customersResult, devicesResult] = await Promise.all([
    supabase
      .from("service_orders")
      .select(
        "*, customer:customers(full_name, phone), device:devices(device_type, brand, model), technician:profiles!assigned_technician_id(full_name)",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(0, limit - 1),
    supabase
      .from("customers")
      .select("id, full_name, phone")
      .order("full_name", { ascending: true })
      .limit(500),
    supabase
      .from("devices")
      .select(
        "id, customer_id, device_type, brand, model, serial_number, notes, created_at",
      )
      .order("brand", { ascending: true })
      .limit(500),
  ]);

  const orders = (ordersResult.data ?? []) as Order[];
  const total = ordersResult.count ?? 0;

  return (
    <>
      <PageHeader
        title="Order Servis"
        description="Kelola tiket servis: catat keluhan, pilih perangkat, lalu pantau status dan riwayatnya."
      />
      <OrderManager
        orders={orders}
        total={total}
        customers={(customersResult.data ?? []) as CustomerOption[]}
        devices={(devicesResult.data ?? []) as Device[]}
        canDelete={can(session.permissions, "orders", "delete")}
        canCreate={canCreateOrders(session.role)}
        initialFilter={
          params.filter === "pengajuan_batal" ? "pengajuan_batal" : "all"
        }
      />
      <LoadMore
        shown={orders.length}
        total={total}
        href={(next) =>
          `/admin/order?batas=${next}${
            params.filter === "pengajuan_batal" ? "&filter=pengajuan_batal" : ""
          }`
        }
      />
    </>
  );
}
