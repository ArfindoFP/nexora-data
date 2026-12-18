import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { requireStaffPage } from "@/lib/admin/guard";
import { referralIsActive } from "@/lib/admin/referral";
import type { Referral } from "@/lib/admin/types";
import { dbErrorMessage } from "@/lib/supabase/http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { ReferralManager, type ReferralListed } from "./referral-manager";

export const instant = false;

export const metadata = { title: "Referral" };

type ReferralRow = Referral & { orders?: { count: number }[] };

export default async function ReferralsPage() {
  const session = await requireStaffPage("referrals");
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("referral_codes")
    .select("*, orders:service_orders(count)")
    .order("created_at", { ascending: false })
    .limit(500);

  const referrals: ReferralListed[] = ((data ?? []) as ReferralRow[]).map(
    (row) => {
      const { orders, ...referral } = row;
      return {
        ...referral,
        order_count: orders?.[0]?.count ?? 0,
        is_current: referralIsActive(referral),
      };
    },
  );

  return (
    <>
      <PageHeader
        title="Referral"
        description="Kode milik mitra atau pelanggan yang merekomendasikan. Diskon diterapkan manual di invoice draft."
      />

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-[var(--blk-error)]/40 bg-[var(--blk-error-soft)] px-4 py-3 text-sm text-[color:var(--blk-error)]"
        >
          Gagal memuat kode referral: {dbErrorMessage(error)}
        </p>
      ) : null}

      <ReferralManager
        referrals={referrals}
        canManage={can(session.permissions, "referrals", "manage")}
        canDelete={can(session.permissions, "referrals", "delete")}
      />
    </>
  );
}
