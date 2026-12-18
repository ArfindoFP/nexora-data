import { revalidateTag } from "next/cache";

import { logAudit } from "@/lib/admin/audit";
import { getStaffSession } from "@/lib/supabase/auth";
import {
  dbErrorResponse,
  jsonError,
  jsonOk,
  parseBody,
} from "@/lib/supabase/http";
import { rateDecisionSchema, uuidParamSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

/** Owner menyetujui atau menolak pengajuan tarif. */
export async function PATCH(request: Request, context: Context) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);
  if (session.role !== "owner") {
    return jsonError(
      "Hanya owner yang boleh menyetujui tarif. Minta owner meninjau pengajuan ini.",
      403,
    );
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) return jsonError("ID tidak valid. Muat ulang halaman lalu coba lagi.", 422);

  const body = await parseBody(request, rateDecisionSchema);
  if ("error" in body) return body.error;

  const supabase = await createSupabaseServerClient();

  if (body.data.action === "tolak") {
    const { data, error } = await supabase
      .from("rate_proposals")
      .update({
        status: "ditolak",
        reviewed_by: session.userId,
        reviewed_at: new Date().toISOString(),
        review_note: body.data.note ?? null,
      })
      .eq("id", parsedId.data)
      .eq("status", "menunggu")
      .select("id")
      .maybeSingle();

    const mapped = dbErrorResponse(error);
    if (mapped) return mapped;
    if (!data) {
      return jsonError(
        "Pengajuan tidak ditemukan atau sudah diproses. Muat ulang daftar tarif untuk melihat status terbaru.",
        409,
      );
    }

    await logAudit({
      action: "rate.reject",
      entity: "rate_proposals",
      entityId: parsedId.data,
      metadata: { note: body.data.note ?? null },
    });

    return jsonOk({ status: "ditolak" });
  }

  const { data, error } = await supabase.rpc("approve_rate_proposal", {
    p_proposal_id: parsedId.data,
  });

  if (error) {
    const mapped = dbErrorResponse(error);
    if (mapped) return mapped;

    console.error("rate approve:", error);
    return jsonError(
      "Gagal menyetujui pengajuan tarif. Muat ulang halaman tarif lalu coba lagi.",
      500,
    );
  }

  revalidateTag("rates", "max");

  await logAudit({
    action: "rate.apply",
    entity: "rate_proposals",
    entityId: parsedId.data,
    metadata: { rate_id: data },
  });

  return jsonOk({ rate_id: data });
}
