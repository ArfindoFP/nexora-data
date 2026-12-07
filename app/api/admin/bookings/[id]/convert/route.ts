import { logAudit } from "@/lib/admin/audit";
import { canCreateOrders } from "@/lib/admin/order-access";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { jsonError, jsonOk } from "@/lib/supabase/http";
import { uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

type ConvertedRow = { order_id: string; ticket_number: string };

/** Booking → pelanggan + perangkat + order servis lewat satu transaksi DB. */
export async function POST(_request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Tidak terautentikasi", 401);

  const bookingForbidden = requirePermission(session, "bookings", "manage");
  if (bookingForbidden) return bookingForbidden;

  const orderForbidden = requirePermission(session, "orders", "manage");
  if (orderForbidden) return orderForbidden;

  if (!canCreateOrders(session.role)) {
    return jsonError("Hanya owner/admin yang boleh membuat order.", 403);
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) return jsonError("ID tidak valid", 422);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("convert_booking", {
    p_booking_id: parsedId.data,
  });

  if (error) {
    if (error.code === "P0002") {
      return jsonError("Booking tidak ditemukan", 404);
    }
    if (error.code === "P0001") return jsonError(error.message, 409);
    if (error.code === "42501") return jsonError("Akses ditolak", 403);
    console.error("booking convert:", error);
    return jsonError("Gagal mengonversi booking", 500);
  }

  const row = (Array.isArray(data) ? data[0] : data) as ConvertedRow | null;
  if (!row) return jsonError("Gagal mengonversi booking", 500);

  await logAudit({
    action: "booking.convert",
    entity: "service_bookings",
    entityId: parsedId.data,
    metadata: {
      order_id: row.order_id,
      ticket_number: row.ticket_number,
    },
  });

  return jsonOk({ order_id: row.order_id, ticket_number: row.ticket_number }, 201);
}
