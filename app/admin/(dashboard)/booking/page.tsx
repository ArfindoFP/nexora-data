import { LoadMore } from "@/components/admin/load-more";
import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { requireStaffPage } from "@/lib/admin/guard";
import { parseListLimit } from "@/lib/admin/list-limit";
import type { Booking } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { BookingManager } from "./booking-manager";

export const instant = false;

export const metadata = { title: "Booking" };

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ batas?: string }>;
}) {
  const session = await requireStaffPage("bookings");
  const limit = parseListLimit((await searchParams).batas);
  const supabase = await createSupabaseServerClient();

  const { data, count } = await supabase
    .from("service_bookings")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(0, limit - 1);

  const bookings = (data ?? []) as Booking[];
  const total = count ?? 0;

  return (
    <>
      <PageHeader
        title="Booking"
        description="Permintaan servis dari website. Konfirmasi lewat WhatsApp, lalu jadikan tiket saat unit diterima."
      />
      <BookingManager
        bookings={bookings}
        total={total}
        canManage={can(session.permissions, "bookings", "manage")}
        canConvert={
          can(session.permissions, "bookings", "manage") &&
          can(session.permissions, "orders", "manage") &&
          session.role !== "teknisi"
        }
      />
      <LoadMore
        shown={bookings.length}
        total={total}
        href={(next) => `/admin/booking?batas=${next}`}
      />
    </>
  );
}
