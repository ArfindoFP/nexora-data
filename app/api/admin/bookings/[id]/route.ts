import { logAudit } from "@/lib/admin/audit";
import { canTransitionBooking } from "@/lib/admin/status-flow";
import type { BookingStatus } from "@/lib/admin/types";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import {
  dbErrorResponse,
  jsonError,
  jsonOk,
  parseBody,
} from "@/lib/supabase/http";
import { bookingUpdateSchema, uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "bookings", "manage");
  if (forbidden) return forbidden;

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const body = await parseBody(request, bookingUpdateSchema);
  if ("error" in body) return body.error;
  if (Object.keys(body.data).length === 0) {
    return jsonError("Tidak ada field yang dikirim untuk diubah. Ubah minimal satu isian lalu simpan lagi.", 422);
  }

  const supabase = await createSupabaseServerClient();

  const { data: current, error: readError } = await supabase
    .from("service_bookings")
    .select("status")
    .eq("id", parsedId.data)
    .maybeSingle<{ status: BookingStatus }>();

  const readMapped = dbErrorResponse(readError);
  if (readMapped) return readMapped;
  if (!current) return jsonError("Booking tidak ditemukan. Muat ulang daftar booking lalu pilih booking yang masih ada.", 404);

  const { status, scheduled_at } = body.data;

  if (status && status !== current.status) {
    if (!canTransitionBooking(current.status, status)) {
      return jsonError(
        `Status ${current.status} tidak boleh langsung ke ${status}.`,
        422,
      );
    }
    if (status === "dijadwalkan" && !scheduled_at) {
      return jsonError("Jadwal wajib diisi saat menjadwalkan booking. Isi tanggal dan jam lalu simpan lagi.", 422);
    }
  }

  if (scheduled_at && (status ?? current.status) !== "dijadwalkan") {
    return jsonError("Jadwal hanya bisa diisi untuk status Dijadwalkan. Ubah status booking ke Dijadwalkan dulu atau kosongkan jadwal.", 422);
  }

  const { data, error } = await supabase
    .from("service_bookings")
    .update(body.data)
    .eq("id", parsedId.data)
    .select("*")
    .maybeSingle();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Booking tidak ditemukan. Muat ulang daftar booking lalu pilih booking yang masih ada.", 404);

  await logAudit({
    action: "booking.update",
    entity: "service_bookings",
    entityId: parsedId.data,
    metadata: { status: body.data.status ?? null },
  });

  return jsonOk(data);
}
