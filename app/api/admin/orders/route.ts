import { canCreateOrders } from "@/lib/admin/order-access";
import { referralIsActive } from "@/lib/admin/referral";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseBody, parseQuery } from "@/lib/supabase/http";
import { orderCreateSchema, ordersQuerySchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ORDER_SELECT =
  "*, customer:customers(full_name, phone), device:devices(device_type, brand, model), technician:profiles!assigned_technician_id(full_name)";

export async function GET(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const query = parseQuery(request, ordersQuerySchema);
  if ("error" in query) return query.error;

  const { status, customer_id, limit, offset } = query.data;
  const supabase = await createSupabaseServerClient();

  let builder = supabase
    .from("service_orders")
    .select(ORDER_SELECT, { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (status) builder = builder.eq("status", status);
  if (customer_id) builder = builder.eq("customer_id", customer_id);
  if (session.role === "teknisi") {
    builder = builder.eq("assigned_technician_id", session.userId);
  }

  const { data, error, count } = await builder;

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;

  return jsonOk({ items: data ?? [], total: count ?? 0, limit, offset });
}

export async function POST(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "orders", "manage");
  if (forbidden) return forbidden;

  if (!canCreateOrders(session.role)) {
    return jsonError("Hanya owner/admin yang boleh membuat order. Minta owner/admin membuat order ini.", 403);
  }

  const body = await parseBody(request, orderCreateSchema);
  if ("error" in body) return body.error;

  const supabase = await createSupabaseServerClient();

  if (body.data.referral_code_id) {
    const { data: referral } = await supabase
      .from("referral_codes")
      .select("is_active, starts_at, ends_at, discount_type, discount_value")
      .eq("id", body.data.referral_code_id)
      .maybeSingle<{
        is_active: boolean;
        starts_at: string | null;
        ends_at: string | null;
        discount_type: "percent" | "amount";
        discount_value: number;
      }>();
    if (!referral || !referralIsActive(referral)) {
      return jsonError("Kode referral tidak ditemukan atau tidak berlaku. Pilih kode referral yang masih aktif lalu simpan lagi.", 422);
    }
  }

  const { data, error } = await supabase
    .from("service_orders")
    .insert(body.data)
    .select(ORDER_SELECT)
    .single();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;

  return jsonOk(data, 201);
}
