import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/access";
import { requireStaffPage } from "@/lib/admin/guard";
import type {
  GalleryItemRow,
  ServiceOfferingRow,
  SiteHeroRow,
} from "@/lib/site-content";
import { dbErrorMessage } from "@/lib/supabase/http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { ContentManager } from "./content-manager";

export const instant = false;

export const metadata = { title: "Konten" };

const HERO_SELECT =
  "eyebrow, title, subtitle, badge_1, badge_2, badge_3, image_url, image_alt";

export default async function ContentPage() {
  const session = await requireStaffPage("content");
  const supabase = await createSupabaseServerClient();

  // Semua baris, termasuk yang nonaktif: admin perlu melihat yang disembunyikan.
  const [heroResult, servicesResult, galleryResult] = await Promise.all([
    supabase.from("site_hero").select(HERO_SELECT).maybeSingle(),
    supabase
      .from("service_offerings")
      .select("*")
      .order("kind")
      .order("sort_order")
      .limit(200),
    supabase.from("gallery_items").select("*").order("sort_order").limit(200),
  ]);

  const loadError =
    dbErrorMessage(heroResult.error) ??
    dbErrorMessage(servicesResult.error) ??
    dbErrorMessage(galleryResult.error);

  return (
    <>
      <PageHeader
        title="Konten"
        description="Kelola teks hero, kartu layanan, dan galeri sebelum-sesudah yang tampil di situs publik."
      />

      {loadError ? (
        <p
          role="alert"
          className="mt-6 rounded-xl border border-[var(--blk-error)]/40 bg-[var(--blk-error-soft)] px-4 py-3 text-sm text-[color:var(--blk-error)]"
        >
          Gagal memuat konten: {loadError}
        </p>
      ) : null}

      <div className="mt-6">
        <ContentManager
          hero={(heroResult.data ?? null) as SiteHeroRow | null}
          services={(servicesResult.data ?? []) as ServiceOfferingRow[]}
          gallery={(galleryResult.data ?? []) as GalleryItemRow[]}
          canManage={can(session.permissions, "content", "manage")}
          canDelete={can(session.permissions, "content", "delete")}
        />
      </div>
    </>
  );
}
