import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { unstable_noStore } from "next/cache";

import { AdminShell } from "@/components/admin/admin-shell";
import { RealtimeRefresher } from "@/components/admin/realtime-refresher";
import { ToastProvider } from "@/components/admin/toast";
import { getStaffSession } from "@/lib/supabase/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instant = false;

const ACTIVE_STATUSES = [
  "masuk",
  "diagnosa",
  "menunggu_persetujuan",
  "dikerjakan",
  "menunggu_sparepart",
];

export default async function AdminDashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  unstable_noStore();
  const session = await getStaffSession();
  if (!session) redirect("/admin/login");

  const supabase = await createSupabaseServerClient();
  const wantsOrders = session.permissions.orders.view;
  const wantsTestimonials = session.permissions.testimonials.view;

  const [orders, testimonials] = await Promise.all([
    wantsOrders
      ? supabase
          .from("service_orders")
          .select("id", { count: "exact", head: true })
          .in("status", ACTIVE_STATUSES)
      : Promise.resolve({ count: 0 }),
    wantsTestimonials
      ? supabase
          .from("testimonials")
          .select("id", { count: "exact", head: true })
          .eq("status", "menunggu")
      : Promise.resolve({ count: 0 }),
  ]);

  return (
    <ToastProvider>
      <AdminShell
        user={{
          fullName: session.fullName,
          email: session.email,
          role: session.role,
        }}
        permissions={session.permissions}
        badges={{
          orders: orders.count ?? 0,
          testimonials: testimonials.count ?? 0,
        }}
      >
        <RealtimeRefresher />
        {children}
      </AdminShell>
    </ToastProvider>
  );
}






