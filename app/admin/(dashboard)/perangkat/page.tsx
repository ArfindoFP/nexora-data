import { LoadMore } from "@/components/admin/load-more";
import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { requireStaffPage } from "@/lib/admin/guard";
import { parseListLimit } from "@/lib/admin/list-limit";
import type { CustomerOption, Device } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { DeviceManager } from "./device-manager";

export const instant = false;

export const metadata = { title: "Perangkat" };

export default async function DevicesPage({
  searchParams,
}: {
  searchParams: Promise<{ batas?: string }>;
}) {
  const session = await requireStaffPage("devices");
  const limit = parseListLimit((await searchParams).batas);
  const supabase = await createSupabaseServerClient();

  const [devicesResult, customersResult] = await Promise.all([
    supabase
      .from("devices")
      .select("*, customer:customers(full_name, phone)", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(0, limit - 1),
    supabase
      .from("customers")
      .select("id, full_name, phone")
      .order("full_name", { ascending: true })
      .limit(500),
  ]);

  return (
    <>
      <PageHeader
        title="Perangkat"
        description="Perangkat milik pelanggan. Satu perangkat bisa dipakai untuk beberapa order servis."
      />
      <DeviceManager
        devices={(devicesResult.data ?? []) as Device[]}
        total={devicesResult.count ?? 0}
        customers={(customersResult.data ?? []) as CustomerOption[]}
        canManage={can(session.permissions, "devices", "manage")}
        canDelete={can(session.permissions, "devices", "delete")}
      />
      <LoadMore
        shown={devicesResult.data?.length ?? 0}
        total={devicesResult.count ?? 0}
        href={(next) => `/admin/perangkat?batas=${next}`}
      />
    </>
  );
}
