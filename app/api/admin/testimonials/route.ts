import { logAudit } from "@/lib/admin/audit";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseBody, parseQuery } from "@/lib/supabase/http";
import {
  adminTestimonialCreateSchema,
  testimonialsQuerySchema,
} from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "testimonials", "view");
  if (forbidden) return forbidden;

  const query = parseQuery(request, testimonialsQuerySchema);
  if ("error" in query) return query.error;

  const { status, limit, offset } = query.data;
  const supabase = await createSupabaseServerClient();

  let builder = supabase
    .from("testimonials")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (status) builder = builder.eq("status", status);

  const { data, error, count } = await builder;

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;

  return jsonOk({ items: data ?? [], total: count ?? 0, limit, offset });
}

/** Tambah ulasan yang disalin admin dari Google Maps; langsung tayang. */
export async function POST(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "testimonials", "manage");
  if (forbidden) return forbidden;

  const body = await parseBody(request, adminTestimonialCreateSchema);
  if ("error" in body) return body.error;

  const { customer_name, rating, message, source_url, avatar_url, created_at } = body.data;
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("testimonials")
    .insert({
      customer_name,
      rating,
      message,
      source: "google_maps",
      source_url: source_url ?? null,
      avatar_url: avatar_url ?? null,
      status: "disetujui",
      moderated_by: session.userId,
      moderated_at: new Date().toISOString(),
      // Tanggal ulasan asli disimpan tengah hari WIB agar tidak bergeser hari.
      ...(created_at
        ? { created_at: new Date(`${created_at}T12:00:00+07:00`).toISOString() }
        : {}),
    })
    .select("*")
    .single();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Testimoni gagal disimpan. Muat ulang halaman testimoni lalu coba simpan lagi.", 500);

  await logAudit({
    action: "testimonial.create",
    entity: "testimonials",
    entityId: data.id,
    metadata: { source: "google_maps" },
  });

  return jsonOk(data, 201);
}
