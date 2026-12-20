import { toPublicWarranty } from "@/lib/public/warranty";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getClientIp, jsonError, jsonOk, parseBody } from "@/lib/supabase/http";
import { rateLimit } from "@/lib/supabase/rate-limit";
import { publicWarrantySchema } from "@/lib/supabase/schemas";

type OrderRow = {
  id: string;
  ticket_number: string;
  device_id: string;
  customer_id: string;
};

const NOT_FOUND_MESSAGE =
  "Data garansi tidak ditemukan. Periksa nomor tiket dan nomor WhatsApp.";

type WarrantyRow = {
  duration_days: number;
  starts_at: string;
  expires_at: string;
  terms: string | null;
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
  const ipLimit = await rateLimit(`warranty:ip:${ip}`, 20, 10 * 60_000);
  if (!ipLimit.ok) return tooManyRequests(ipLimit.retryAfterSeconds);

  const body = await parseBody(request, publicWarrantySchema);
  if ("error" in body) return body.error;

  const { ticket_number, phone } = body.data;

  const ticketLimit = await rateLimit(
    `warranty:ticket:${ticket_number}`,
    10,
    10 * 60_000,
  );
  if (!ticketLimit.ok) return tooManyRequests(ticketLimit.retryAfterSeconds);

  const supabase = createSupabaseAdminClient();

  const { data: order, error: orderError } = await supabase
    .from("service_orders")
    .select("id, ticket_number, device_id, customer_id")
    .eq("ticket_number", ticket_number)
    .maybeSingle<OrderRow>();

  if (orderError) {
    console.error("public warranty order query:", orderError);
    return jsonError("Terjadi kesalahan pada server", 500);
  }

  if (!order) {
    return jsonError(NOT_FOUND_MESSAGE, 404);
  }

  // Verifikasi nomor WhatsApp terdaftar
  const { data: customer, error: customerError } = await supabase
    .from("customers")
    .select("phone")
    .eq("id", order.customer_id)
    .maybeSingle<{ phone: string }>();

  if (customerError) {
    console.error("public warranty customer query:", customerError);
    return jsonError("Terjadi kesalahan pada server", 500);
  }

  if (!customer || customer.phone !== phone) {
    // Pesan sama dengan tiket tidak ditemukan (tidak bocorkan keberadaan tiket)
    return jsonError(NOT_FOUND_MESSAGE, 404);
  }

  const [deviceResult, warrantyResult] = await Promise.all([
    supabase
      .from("devices")
      .select("device_type")
      .eq("id", order.device_id)
      .maybeSingle<{ device_type: string }>(),
    supabase
      .from("service_warranties")
      .select("duration_days, starts_at, expires_at, terms")
      .eq("order_id", order.id)
      .maybeSingle<WarrantyRow>(),
  ]);

  if (deviceResult.error || warrantyResult.error) {
    console.error(
      "public warranty query:",
      deviceResult.error ?? warrantyResult.error,
    );
    return jsonError("Terjadi kesalahan pada server", 500);
  }

  if (!warrantyResult.data) {
    return jsonError(
      "Belum ada garansi untuk tiket ini. Garansi terbit saat unit diserahkan.",
      404,
    );
  }

  const warranty = warrantyResult.data;

  // Hanya field aman: tiket, jenis perangkat, masa garansi, dan syarat.
  return jsonOk(
    toPublicWarranty(
      {
        ticket_number: order.ticket_number,
        device_type: deviceResult.data?.device_type ?? null,
        duration_days: warranty.duration_days,
        starts_at: warranty.starts_at,
        expires_at: warranty.expires_at,
        terms: warranty.terms,
      },
      new Date(),
    ),
  );
}
