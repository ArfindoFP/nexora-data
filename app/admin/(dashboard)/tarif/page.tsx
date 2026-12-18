import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { requireStaffPage } from "@/lib/admin/guard";
import type { Rate, RateProposal } from "@/lib/admin/types";
import { dbErrorMessage } from "@/lib/supabase/http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { RateManager } from "./rate-manager";

export const instant = false;

export const metadata = { title: "Tarif" };

export default async function RatesPage() {
  const session = await requireStaffPage("rates");
  const supabase = await createSupabaseServerClient();

  const [ratesResult, proposalsResult] = await Promise.all([
    supabase
      .from("service_rates")
      .select("*")
      .order("kind")
      .order("device_type")
      .order("sort_order")
      .limit(500),
    supabase
      .from("rate_proposals")
      .select(
        "*, requester:profiles!requested_by(full_name), reviewer:profiles!reviewed_by(full_name)",
      )
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const loadError =
    dbErrorMessage(ratesResult.error) ?? dbErrorMessage(proposalsResult.error);

  return (
    <>
      <PageHeader
        title="Tarif"
        description="Kelola rentang harga yang tampil di halaman publik. Admin mengusulkan perubahan; owner menyetujui."
      />

      {loadError ? (
        <p
          role="alert"
          className="rounded-xl border border-[var(--blk-error)]/40 bg-[var(--blk-error-soft)] px-4 py-3 text-sm text-[color:var(--blk-error)]"
        >
          Gagal memuat tarif: {loadError}
        </p>
      ) : null}

      <RateManager
        rates={(ratesResult.data ?? []) as Rate[]}
        proposals={(proposalsResult.data ?? []) as RateProposal[]}
        canManage={can(session.permissions, "rates", "manage")}
        isOwner={session.role === "owner"}
      />
    </>
  );
}
