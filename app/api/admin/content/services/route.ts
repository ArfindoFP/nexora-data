import { revalidateTag } from "next/cache";

import { logAudit } from "@/lib/admin/audit";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseBody } from "@/lib/supabase/http";
import { serviceOfferingCreateSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "content", "manage");
  if (forbidden) return forbidden;

  const body = await parseBody(request, serviceOfferingCreateSchema);
  if ("error" in body) return body.error;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("service_offerings")
    .insert(body.data)
    .select("*")
    .single();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;

  await logAudit({
    action: "content.service.create",
    entity: "service_offerings",
    entityId: data.id,
    metadata: { kind: data.kind, slug: data.slug },
  });

  revalidateTag("site-content", "max");

  return jsonOk(data, 201);
}
