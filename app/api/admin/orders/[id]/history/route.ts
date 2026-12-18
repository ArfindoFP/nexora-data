import { canAccessOrder } from "@/lib/admin/order-access";
import { getStaffSession } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseQuery } from "@/lib/supabase/http";
import { paginationQuerySchema, uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const rawId = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawId.id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const query = parseQuery(request, paginationQuerySchema);
  if ("error" in query) return query.error;

  const { limit, offset } = query.data;
  const supabase = await createSupabaseServerClient();

  const { data: order, error: orderError } = await supabase
    .from("service_orders")
    .select("assigned_technician_id")
    .eq("id", parsedId.data)
    .maybeSingle<{ assigned_technician_id: string | null }>();

  const orderMapped = dbErrorResponse(orderError);
  if (orderMapped) return orderMapped;
  if (!order || !canAccessOrder(session.role, session.userId, order)) {
    return jsonError("Order servis tidak ditemukan. Muat ulang daftar order lalu pilih order yang masih ada.", 404);
  }

  const { data, error, count } = await supabase
    .from("service_status_history")
    .select("*, staff:profiles(full_name)", { count: "exact" })
    .eq("order_id", parsedId.data)
    .order("created_at", { ascending: true })
    .range(offset, offset + limit - 1);

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;

  return jsonOk({ items: data ?? [], total: count ?? 0, limit, offset });
}
