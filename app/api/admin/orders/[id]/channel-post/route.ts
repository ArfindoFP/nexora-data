import { canAccessOrder } from "@/lib/admin/order-access";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { jsonError, jsonOk } from "@/lib/supabase/http";
import { uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureOrderPost } from "@/lib/telegram/channel";

type Context = { params: Promise<{ id: string }> };

/** Tombol manual "Kirim ke channel" untuk order tanpa foto. */
export async function POST(_request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Tidak terautentikasi", 401);

  const forbidden = requirePermission(session, "orders", "manage");
  if (forbidden) return forbidden;

  const rawId = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawId.id);
  if (!parsedId.success) return jsonError("ID tidak valid", 422);

  const supabase = await createSupabaseServerClient();
  const { data: order } = await supabase
    .from("service_orders")
    .select("assigned_technician_id")
    .eq("id", parsedId.data)
    .maybeSingle<{ assigned_technician_id: string | null }>();

  if (!order) return jsonError("Order tidak ditemukan", 404);
  if (!canAccessOrder(session.role, session.userId, order)) {
    return jsonError("Akses ditolak", 403);
  }

  const status = await ensureOrderPost(parsedId.data);

  if (status === "posted") return jsonOk({ status });
  if (status === "exists") {
    return jsonError("Order ini sudah punya postingan di channel.", 409);
  }
  if (status === "skipped") {
    return jsonError("TELEGRAM_CHANNEL_ID belum diisi di server.", 422);
  }
  if (status === "no-photo") {
    return jsonError("Unggah minimal 1 foto before dulu.", 422);
  }
  return jsonError("Gagal mengirim postingan ke channel.", 502);
}
