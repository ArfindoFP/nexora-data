import { revalidateTag } from "next/cache";

import { logAudit } from "@/lib/admin/audit";
import { changedImageUrls, deleteUnusedGalleryImage } from "@/lib/admin/site-content-storage";
import { getStaffSession, requirePermission } from "@/lib/supabase/auth";
import { dbErrorResponse, jsonError, jsonOk, parseBody } from "@/lib/supabase/http";
import { heroUpdateSchema } from "@/lib/supabase/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const HERO_SELECT =
  "eyebrow, title, subtitle, badge_1, badge_2, badge_3, image_url, image_alt, updated_at";

// Hero hanya punya satu baris (PK boolean `id`), jadi simpan = upsert.
export async function PATCH(request: Request) {
  const session = await getStaffSession();
  if (!session) return jsonError("Sesi admin tidak ditemukan atau sudah habis. Login ulang di /admin/login lalu coba lagi.", 401);

  const forbidden = requirePermission(session, "content", "manage");
  if (forbidden) return forbidden;

  const body = await parseBody(request, heroUpdateSchema);
  if ("error" in body) return body.error;

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: existingError } = await supabase
    .from("site_hero")
    .select("image_url")
    .maybeSingle<{ image_url: string }>();

  const mappedExisting = dbErrorResponse(existingError);
  if (mappedExisting) return mappedExisting;

  const { data, error } = await supabase
    .from("site_hero")
    .upsert({ id: true, ...body.data }, { onConflict: "id" })
    .select(HERO_SELECT)
    .single();

  const mapped = dbErrorResponse(error);
  if (mapped) return mapped;

  for (const oldUrl of changedImageUrls(
    { image_url: existing?.image_url },
    { image_url: body.data.image_url },
  )) {
    await deleteUnusedGalleryImage(oldUrl);
  }

  await logAudit({
    action: "content.hero.update",
    entity: "site_hero",
    entityId: null,
    metadata: { badge: data?.badge_3 ?? null },
  });

  revalidateTag("site-content", "max");

  return jsonOk(data);
}
