import { redirect } from "next/navigation";

import { PageHeader } from "@/components/admin/ui";
import { requireStaffPage } from "@/lib/admin/guard";
import { canCreateOrders } from "@/lib/admin/order-access";
import { referralIsActive } from "@/lib/admin/referral";
import type { Referral, ReferralOption } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { PenerimaanManager } from "./penerimaan-manager";

export const instant = false;

export const metadata = { title: "Penerimaan Unit" };

export default async function PenerimaanPage() {
  const session = await requireStaffPage("orders", "manage");
  // Teknisi mengerjakan order, bukan menerima unit baru.
  if (!canCreateOrders(session.role)) redirect("/admin/order");

  const supabase = await createSupabaseServerClient();

  const referralsResult = await supabase
    .from("referral_codes")
    .select("id, code, is_active, starts_at, ends_at, discount_type, discount_value")
    .order("code", { ascending: true })
    .limit(200);

  const referrals: ReferralOption[] = ((referralsResult.data ?? []) as Referral[])
    .filter((referral) => referralIsActive(referral))
    .map((referral) => ({ id: referral.id, code: referral.code }));

  return (
    <>
      <PageHeader
        title="Penerimaan Unit"
        description="Meja terima: pilih pelanggan, daftarkan perangkat, catat keluhan dan bawaan, lalu buat tiket servis."
      />
      <PenerimaanManager referrals={referrals} />
    </>
  );
}
