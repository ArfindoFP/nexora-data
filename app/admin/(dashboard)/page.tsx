import { OverviewView } from "@/components/admin/overview-view";
import { can } from "@/lib/admin/access";
import { requireStaffPage } from "@/lib/admin/guard";
import { loadOverviewData } from "@/lib/admin/overview-data";
import { resolvePeriod } from "@/lib/admin/period";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instant = false;

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ periode?: string; dari?: string; sampai?: string }>;
}) {
  const session = await requireStaffPage("dashboard");
  if (!can(session.permissions, "dashboard", "view")) return null;

  const now = new Date();
  const period = resolvePeriod(await searchParams, now);
  const supabase = await createSupabaseServerClient();
  const data = await loadOverviewData(supabase, {
    session: { fullName: session.fullName, role: session.role },
    period,
    now,
  });

  return <OverviewView data={data} period={period} role={session.role} />;
}
