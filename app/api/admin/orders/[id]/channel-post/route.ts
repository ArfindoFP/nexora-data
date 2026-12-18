import { canAccessOrder } from "@/lib/admin/order-access";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk } from "@/lib/supabase/http";
import { uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureOrderPost, orderPostFailure } from "@/lib/telegram/channel";

type Context = { params: Promise<{ id: string }> };

/** Tombol manual "Kirim ke channel" untuk order tanpa foto. */
export async function POST(_request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "orders", "manage");
  if (forbidden) return forbidden;

  const rawId = await context.params;
  const parsedId = uuidParamSchema.safeParse(rawId.id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const supabase = await createSupabaseServerClient();
  const { data: order, error: orderError } = await supabase
    .from("service_orders")
    .select("assigned_technician_id")
    .eq("id", parsedId.data)
    .maybeSingle<{ assigned_technician_id: string | null }>();

  const mapped = dbErrorResponse(orderError);
  if (mapped) return mapped;

  if (!order) {
    return jsonError(
      "Order tidak ditemukan. Muat ulang daftar order lalu coba lagi.",
      404,
    );
  }
  if (!canAccessOrder(session.role, session.userId, order)) {
    return jsonError(
      "Anda tidak boleh mengakses order teknisi lain. Hanya teknisi yang ditugaskan atau owner/admin yang bisa membuka order ini.",
      403,
    );
  }

  const status = await ensureOrderPost(parsedId.data);

  if (status === "posted") return jsonOk({ status });
  if (status === "exists") {
    return jsonError(
      "Order ini sudah punya postingan di channel. Buka channel untuk melihat postingan tersebut.",
      409,
    );
  }
  const failure = orderPostFailure(status);
  return jsonError(
    failure?.message ?? "Gagal mengirim postingan ke channel. Coba lagi beberapa saat lagi.",
    failure?.status ?? 502,
  );
}
