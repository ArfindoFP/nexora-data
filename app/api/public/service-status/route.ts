import { toPublicTracking } from "@/lib/public/tracking";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getClientIp, jsonError, jsonOk, parseBody } from "@/lib/supabase/http";
import { rateLimit } from "@/lib/supabase/rate-limit";
import { publicServiceStatusSchema } from "@/lib/supabase/schemas";

type OrderRow = {
  id: string;
  ticket_number: string;
  status: string;
  estimated_finish_at: string | null;
  device_id: string;
  customer_id: string;
};

type CustomerRow = {
  phone: string;
};

function tooManyRequests(retryAfterSeconds: number) {
  const response = jsonError(
    "Terlalu banyak permintaan. Coba lagi beberapa saat lagi.",
    429,
  );
  response.headers.set("Retry-After", String(retryAfterSeconds));
  return response;
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const ipLimit = await rateLimit(`status:ip:${ip}`, 20, 10 * 60_000);
  if (!ipLimit.ok) return tooManyRequests(ipLimit.retryAfterSeconds);

  const body = await parseBody(request, publicServiceStatusSchema);
  if ("error" in body) return body.error;

  const { ticket_number, phone } = body.data;

  // Rate limit per tiket
  const ticketLimit = await rateLimit(
    `status:ticket:${ticket_number}`,
    10,
    10 * 60_000,
  );
  if (!ticketLimit.ok) return tooManyRequests(ticketLimit.retryAfterSeconds);

  const supabase = createSupabaseAdminClient();

  const { data: order, error: orderError } = await supabase
    .from("service_orders")
    .select("id, ticket_number, status, estimated_finish_at, device_id, customer_id")
    .eq("ticket_number", ticket_number)
    .maybeSingle<OrderRow>();

  if (orderError) {
    console.error("public service-status order query:", orderError);
    return jsonError("Terjadi kesalahan pada server", 500);
  }

  if (!order) {
    return jsonError("Data servis tidak ditemukan. Periksa nomor tiket dan nomor WhatsApp.", 404);
  }

  // Verifikasi nomor WhatsApp
  const { data: customer, error: customerError } = await supabase
    .from("customers")
    .select("phone")
    .eq("id", order.customer_id)
    .maybeSingle<CustomerRow>();

  if (customerError) {
    console.error("public service-status customer query:", customerError);
    return jsonError("Terjadi kesalahan pada server", 500);
  }

  if (!customer || customer.phone !== phone) {
    // Pesan sama dengan tiket tidak ditemukan (tidak bocorkan keberadaan tiket)
    return jsonError("Data servis tidak ditemukan. Periksa nomor tiket dan nomor WhatsApp.", 404);
  }

  const { data: device, error: deviceError } = await supabase
    .from("devices")
    .select("device_type")
    .eq("id", order.device_id)
    .maybeSingle<{ device_type: string }>();

  if (deviceError) {
    console.error("public service-status device query:", deviceError);
    return jsonError("Terjadi kesalahan pada server", 500);
  }

  // Riwayat status publik
  const { data: history, error: historyError } = await supabase
    .from("service_status_history")
    .select("to_status, public_note, created_at")
    .eq("order_id", order.id)
    .order("created_at", { ascending: true })
    .limit(50);

  if (historyError) {
    console.error("public service-status history query:", historyError);
    return jsonError("Terjadi kesalahan pada server", 500);
  }

  return jsonOk(
    toPublicTracking({
      ticket_number: order.ticket_number,
      device_type: device?.device_type ?? null,
      status: order.status,
      estimated_finish_at: order.estimated_finish_at,
      timeline: history ?? [],
    }),
  );
}