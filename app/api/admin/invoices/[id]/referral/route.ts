import { logAudit } from "@/lib/admin/audit";
import { referralDiscount, referralIsActive } from "@/lib/admin/referral";
import type { InvoiceStatus, Referral } from "@/lib/admin/types";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import {
  dbErrorResponse,
  jsonError,
  jsonOk,
  parseBody,
} from "@/lib/supabase/http";
import { invoiceReferralSchema, uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const INVOICE_SELECT = "*, invoice_items(*), payments(*)";

type Context = { params: Promise<{ id: string }> };

type InvoiceSnapshot = {
  id: string;
  status: InvoiceStatus;
  subtotal: number;
};

/** Terapkan kode referral ke invoice draft; diskon dihitung dari subtotal sekarang. */
export async function POST(request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "invoices", "manage");
  if (forbidden) return forbidden;

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const body = await parseBody(request, invoiceReferralSchema);
  if ("error" in body) return body.error;

  const supabase = await createSupabaseServerClient();

  const { data: invoice, error: invoiceError } = await supabase
    .from("invoices")
    .select("id, status, subtotal")
    .eq("id", parsedId.data)
    .maybeSingle<InvoiceSnapshot>();

  const invoiceMapped = dbErrorResponse(invoiceError);
  if (invoiceMapped) return invoiceMapped;
  if (!invoice) return jsonError("Invoice tidak ditemukan. Muat ulang daftar invoice lalu pilih invoice yang masih ada.", 404);
  if (invoice.status !== "draft") {
    return jsonError("Referral hanya bisa diterapkan pada invoice draft. Buka invoice berstatus Draft lalu simpan ulang.", 422);
  }

  // Staf invoice boleh memakai kode tanpa izin modul referral; baca kode lewat
  // service role, validasi tetap di server.
  const referralClient = createSupabaseAdminClient();
  const { data: referral, error: referralError } = await referralClient
    .from("referral_codes")
    .select("*")
    .ilike("code", body.data.code)
    .maybeSingle<Referral>();

  const referralMapped = dbErrorResponse(referralError);
  if (referralMapped) return referralMapped;
  if (!referral) return jsonError("Kode referral tidak ditemukan. Muat ulang daftar referral lalu pilih kode yang ada.", 404);
  if (!referralIsActive(referral)) {
    return jsonError("Kode referral sudah tidak berlaku. Pilih kode referral yang masih aktif lalu simpan lagi.", 422);
  }

  const discount = referralDiscount(invoice.subtotal, referral);

  const { data, error } = await supabase
    .from("invoices")
    .update({
      discount_amount: discount,
      referral_code: referral.code,
      referral_code_id: referral.id,
    })
    .eq("id", invoice.id)
    .select(INVOICE_SELECT)
    .maybeSingle();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Invoice tidak ditemukan. Muat ulang daftar invoice lalu pilih invoice yang masih ada.", 404);

  await logAudit({
    action: "invoice.referral.apply",
    entity: "invoices",
    entityId: invoice.id,
    metadata: { code: referral.code, discount_amount: discount },
  });

  return jsonOk(data);
}

/** Lepas referral dari invoice draft dan nolkan diskon yang dipasang kode itu. */
export async function DELETE(_request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "invoices", "manage");
  if (forbidden) return forbidden;

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const supabase = await createSupabaseServerClient();

  const { data: invoice, error: invoiceError } = await supabase
    .from("invoices")
    .select("id, status")
    .eq("id", parsedId.data)
    .maybeSingle<InvoiceSnapshot>();

  const invoiceMapped = dbErrorResponse(invoiceError);
  if (invoiceMapped) return invoiceMapped;
  if (!invoice) return jsonError("Invoice tidak ditemukan. Muat ulang daftar invoice lalu pilih invoice yang masih ada.", 404);
  if (invoice.status !== "draft") {
    return jsonError("Referral hanya bisa dilepas dari invoice draft. Buka invoice berstatus Draft lalu lepas referralnya.", 422);
  }

  const { data, error } = await supabase
    .from("invoices")
    .update({
      discount_amount: 0,
      referral_code: null,
      referral_code_id: null,
    })
    .eq("id", invoice.id)
    .select(INVOICE_SELECT)
    .maybeSingle();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;
  if (!data) return jsonError("Invoice tidak ditemukan. Muat ulang daftar invoice lalu pilih invoice yang masih ada.", 404);

  await logAudit({
    action: "invoice.referral.clear",
    entity: "invoices",
    entityId: invoice.id,
  });

  return jsonOk(data);
}
