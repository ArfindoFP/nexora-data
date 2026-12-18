import { revalidateTag } from "next/cache";

import { logAudit } from "@/lib/admin/audit";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import {
  dbErrorResponse,
  jsonError,
  jsonOk,
  parseBody,
} from "@/lib/supabase/http";
import { rateChangeSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type SubmitResult = {
  proposal_id: string;
  rate_id: string | null;
  applied: boolean;
};

/** Admin mengusulkan perubahan tarif; owner yang mengusulkan langsung berlaku. */
export async function POST(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "rates", "manage");
  if (forbidden) return forbidden;

  const body = await parseBody(request, rateChangeSchema);
  if ("error" in body) return body.error;

  const {
    rate_id,
    kind,
    device_type,
    label,
    price_label,
    detail,
    sort_order,
    is_active,
  } = body.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("submit_rate_change", {
    p_kind: kind,
    p_device_type: device_type,
    p_label: label,
    p_price_label: price_label,
    p_detail: detail ?? null,
    p_sort_order: sort_order,
    p_is_active: is_active,
    p_rate_id: rate_id ?? null,
  });

  if (error) {
    const mapped = dbErrorResponse(error);
    if (mapped) return mapped;

    console.error("rate submit:", error);
    return jsonError(
      "Gagal menyimpan pengajuan tarif. Muat ulang halaman tarif lalu coba lagi.",
      500,
    );
  }

  const row = (Array.isArray(data) ? data[0] : data) as SubmitResult | null;
  if (!row) {
    return jsonError(
      "Respons pengajuan tarif tidak berisi data. Muat ulang halaman tarif lalu coba lagi.",
      500,
    );
  }

  await logAudit({
    action: row.applied ? "rate.apply" : "rate.propose",
    entity: "service_rates",
    entityId: row.rate_id,
    metadata: {
      proposal_id: row.proposal_id,
      kind,
      device_type,
      label,
      price_label,
      is_active,
    },
  });

  if (row.applied) revalidateTag("rates", "max");

  return jsonOk(row, row.applied ? 200 : 201);
}
