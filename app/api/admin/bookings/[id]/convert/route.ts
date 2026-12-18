import { logAudit } from "@/lib/admin/audit";
import { canCreateOrders } from "@/lib/admin/order-access";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk } from "@/lib/supabase/http";
import { uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

type ConvertedRow = { order_id: string; ticket_number: string };

/** Booking → pelanggan + perangkat + order servis lewat satu transaksi DB. */
export async function POST(_request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const bookingForbidden = requirePermission(session, "bookings", "manage");
  if (bookingForbidden) return bookingForbidden;

  const orderForbidden = requirePermission(session, "orders", "manage");
  if (orderForbidden) return orderForbidden;

  if (!canCreateOrders(session.role)) {
    return jsonError("Hanya owner/admin yang boleh membuat order. Minta owner/admin membuat order ini.", 403);
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("convert_booking", {
    p_booking_id: parsedId.data,
  });

  if (error) {
    const mapped = dbErrorResponse(error);
    if (mapped) return mapped;
    console.error("booking convert:", error);
    return jsonError(
      "Gagal mengonversi booking menjadi order. Muat ulang data booking lalu coba lagi.",
      500,
    );
  }

  const row = (Array.isArray(data) ? data[0] : data) as ConvertedRow | null;
  if (!row) {
    return jsonError(
      "Respons konversi tidak berisi order. Muat ulang daftar booking lalu coba lagi.",
      500,
    );
  }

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
