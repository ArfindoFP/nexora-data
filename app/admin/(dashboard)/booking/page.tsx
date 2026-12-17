import { redirect } from "next/navigation";

import { Pager } from "@/components/admin/pager";
import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { requireStaffPage } from "@/lib/admin/guard";
import {
  ilikeFilter,
  listHref,
  pageWindow,
  parseListState,
  rangeFor,
} from "@/lib/admin/list-params";
import type { Booking, BookingStatus } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { BookingManager } from "./booking-manager";

export const instant = false;

export const metadata = { title: "Booking" };

const BOOKING_STATUSES: readonly BookingStatus[] = [
  "baru",
  "dikonfirmasi",
  "dijadwalkan",
  "dibatalkan",
];

function parseStatus(
  raw: string | string[] | undefined,
): "semua" | BookingStatus {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (BOOKING_STATUSES as readonly string[]).includes(value ?? "")
    ? (value as BookingStatus)
    : "semua";
}

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireStaffPage("bookings");
  const params = await searchParams;
  const state = parseListState(params);
  const status = parseStatus(params.status);
  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from("service_bookings")
    .select("*", { count: "exact" });

  if (status !== "semua") {
    query = query.eq("status", status);
  }

  if (state.search) {
    const term = state.search;
    query = query.or(
      `${ilikeFilter("reference", term)},${ilikeFilter("full_name", term)},${ilikeFilter("phone", term)}`,
    );
  }

  query = query
    .order("created_at", { ascending: false })
    .order("id", { ascending: true });

  const range = rangeFor(state.page, state.pageSize);
  const [bookingsResult, baruResult, scheduledResult, cancelledResult] =
    await Promise.all([
      query.range(range.from, range.to),
      supabase
        .from("service_bookings")
        .select("id", { count: "exact", head: true })
        .eq("status", "baru"),
      supabase
        .from("service_bookings")
        .select("id", { count: "exact", head: true })
        .in("status", ["dikonfirmasi", "dijadwalkan"]),
      supabase
        .from("service_bookings")
        .select("id", { count: "exact", head: true })
        .eq("status", "dibatalkan"),
    ]);

  const bookings = (bookingsResult.data ?? []) as Booking[];
  const total = bookingsResult.count ?? 0;
  const win = pageWindow(state, total);
  const filters = { status: status === "semua" ? undefined : status };

  if (win.page !== state.page) {
    redirect(listHref("/admin/booking", state, filters, { page: win.page }));
  }

  const stats = {
    total,
    baru: baruResult.count ?? 0,
    scheduled: scheduledResult.count ?? 0,
    cancelled: cancelledResult.count ?? 0,
  };
  const clampedState = { ...state, page: win.page };

  return (
    <>
      <PageHeader
        title="Booking"
        description="Permintaan servis dari website. Konfirmasi lewat WhatsApp, lalu jadikan tiket saat unit diterima."
      />
      <BookingManager
        bookings={bookings}
        stats={stats}
        state={clampedState}
        status={status}
        canManage={can(session.permissions, "bookings", "manage")}
        canConvert={
          can(session.permissions, "bookings", "manage") &&
          can(session.permissions, "orders", "manage") &&
          session.role !== "teknisi"
        }
      />
      <Pager
        path="/admin/booking"
        state={clampedState}
        total={stats.total}
        filters={filters}
      />
    </>
  );
}
