import { LoadMore } from "@/components/admin/load-more";
import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { requireStaffPage } from "@/lib/admin/guard";
import { parseListLimit } from "@/lib/admin/list-limit";
import type { Testimonial } from "@/lib/admin/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { TestimonialManager } from "./testimonial-manager";

export const instant = false;

export const metadata = { title: "Testimoni" };

export default async function TestimonialsPage({
  searchParams,
}: {
  searchParams: Promise<{ batas?: string }>;
}) {
  const session = await requireStaffPage("testimonials");
  const limit = parseListLimit((await searchParams).batas);
  const supabase = await createSupabaseServerClient();

  const { data, count } = await supabase
    .from("testimonials")
    .select("*, order:service_orders(ticket_number)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(0, limit - 1);

  const testimonials = (data ?? []) as Testimonial[];
  const total = count ?? 0;

  return (
    <>
      <PageHeader
        title="Testimoni"
        description="Moderasi testimoni yang dikirim pelanggan. Hanya testimoni berstatus disetujui yang tampil di situs publik."
      />
      <TestimonialManager
        testimonials={testimonials}
        total={total}
        canManage={can(session.permissions, "testimonials", "manage")}
        canDelete={can(session.permissions, "testimonials", "delete")}
      />
      <LoadMore
        shown={testimonials.length}
        total={total}
        href={(next) => `/admin/testimoni?batas=${next}`}
      />
    </>
  );
}
