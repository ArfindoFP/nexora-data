import { LoadMore } from "@/components/admin/load-more";
import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { requireStaffPage } from "@/lib/admin/guard";
import { parseListLimit } from "@/lib/admin/list-limit";
import type { Customer } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { CustomerManager } from "./customer-manager";

export const instant = false;

export const metadata = { title: "Pelanggan" };

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ batas?: string }>;
}) {
  const session = await requireStaffPage("customers");
  const limit = parseListLimit((await searchParams).batas);
  const supabase = await createSupabaseServerClient();
  const { data, count } = await supabase
    .from("customers")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(0, limit - 1);

  const customers = (data ?? []) as Customer[];
  const total = count ?? 0;

  return (
    <>
      <PageHeader
        title="Pelanggan"
        description="Data kontak pelanggan. Nomor HP disimpan dalam format 0xxx dan dipakai untuk cek status servis."
      />
      <CustomerManager
        customers={customers}
        total={total}
        canManage={can(session.permissions, "customers", "manage")}
        canDelete={can(session.permissions, "customers", "delete")}
      />
      <LoadMore
        shown={customers.length}
        total={total}
        href={(next) => `/admin/pelanggan?batas=${next}`}
      />
    </>
  );
}
