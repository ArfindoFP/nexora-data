import { redirect } from "next/navigation";

import { Pager } from "@/components/admin/pager";
import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { testimonialStatusLabels } from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import {
  ilikeFilter,
  listHref,
  pageWindow,
  parseListState,
  rangeFor,
} from "@/lib/admin/list-params";
import type { Testimonial, TestimonialStatus } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { TestimonialManager } from "./testimonial-manager";

export const instant = false;

export const metadata = { title: "Testimoni" };

function parseStatus(
  raw: string | string[] | undefined,
): "all" | TestimonialStatus {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && value in testimonialStatusLabels
    ? (value as TestimonialStatus)
    : "all";
}

export default async function TestimonialsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireStaffPage("testimonials");
  const params = await searchParams;
  const state = parseListState(params);
  const statusFilter = parseStatus(params.status);
  const term = state.search;
  const supabase = await createSupabaseServerClient();

  let orderIds: string[] = [];
  if (term) {
    // shortcut: id pencocokan dibatasi 200; ganti dengan RPC/trigram bila data order membesar.
    const ticketResult = await supabase
      .from("service_orders")
      .select("id")
      .or(ilikeFilter("ticket_number", term))
      .limit(200);
    orderIds = (ticketResult.data ?? []).map((row) => row.id);
  }

  let query = supabase
    .from("testimonials")
    .select("*, order:service_orders(ticket_number)", { count: "exact" });

  if (statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }

  if (term) {
    const parts = [
      ilikeFilter("customer_name", term),
      ilikeFilter("message", term),
      ilikeFilter("phone", term),
    ];
    if (orderIds.length > 0) {
      parts.push(`order_id.in.(${orderIds.join(",")})`);
    }
    query = query.or(parts.join(","));
  }

  query = query
    .order("created_at", { ascending: false })
    .order("id", { ascending: true });

  const range = rangeFor(state.page, state.pageSize);
  const [testimonialsResult, pendingResult, approvedResult, rejectedResult] =
    await Promise.all([
      query.range(range.from, range.to),
      supabase
        .from("testimonials")
        .select("id", { count: "exact", head: true })
        .eq("status", "menunggu"),
      supabase
        .from("testimonials")
        .select("id", { count: "exact", head: true })
        .eq("status", "disetujui"),
      supabase
        .from("testimonials")
        .select("id", { count: "exact", head: true })
        .eq("status", "ditolak"),
    ]);

  const testimonials = (testimonialsResult.data ?? []) as Testimonial[];
  const total = testimonialsResult.count ?? 0;
  const win = pageWindow(state, total);
  const filters = {
    status: statusFilter === "all" ? undefined : statusFilter,
  };

  if (win.page !== state.page) {
    redirect(listHref("/admin/testimoni", state, filters, { page: win.page }));
  }

  const stats = {
    total,
    pending: pendingResult.count ?? 0,
    approved: approvedResult.count ?? 0,
    rejected: rejectedResult.count ?? 0,
  };
  const clampedState = { ...state, page: win.page };

  return (
    <>
      <PageHeader
        title="Testimoni"
        description="Moderasi testimoni yang dikirim pelanggan. Hanya testimoni berstatus disetujui yang tampil di situs publik."
      />
      <TestimonialManager
        testimonials={testimonials}
        stats={stats}
        state={clampedState}
        statusFilter={statusFilter}
        canManage={can(session.permissions, "testimonials", "manage")}
        canDelete={can(session.permissions, "testimonials", "delete")}
      />
      <Pager
        path="/admin/testimoni"
        state={clampedState}
        total={stats.total}
        filters={filters}
      />
    </>
  );
}
