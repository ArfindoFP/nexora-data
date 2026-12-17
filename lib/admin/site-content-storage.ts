import { GALLERY_BUCKET, galleryObjectPath } from "@/lib/site-content";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type ImageUrlMap = Record<string, string | null | undefined>;

/** URL lama yang berubah; field `undefined` berarti tidak diubah. */
export function changedImageUrls(
  previous: ImageUrlMap,
  next: ImageUrlMap,
): string[] {
  const changed = new Set<string>();
  for (const [key, before] of Object.entries(previous)) {
    const after = next[key];
    if (!before || after === undefined || before === after) continue;
    changed.add(before);
  }
  return [...changed];
}

type ContentImageUsage = {
  gallery: Array<{ before_url: string; after_url: string }>;
  hero: Array<{ image_url: string }>;
  services: Array<{ image_url: string | null }>;
  testimonials: Array<{ avatar_url: string | null }>;
};

export function isImageUrlUsedByContent(
  url: string,
  usage: ContentImageUsage,
): boolean {
  return (
    usage.gallery.some(
      (row) => row.before_url === url || row.after_url === url,
    ) ||
    usage.hero.some((row) => row.image_url === url) ||
    usage.services.some((row) => row.image_url === url) ||
    usage.testimonials.some((row) => row.avatar_url === url)
  );
}

/**
 * Hapus objek galeri hanya bila URL-nya tidak dipakai hero, layanan, galeri
 * lain, atau avatar testimoni. Query gagal = objek dibiarkan (lebih baik yatim
 * daripada menghapus foto yang masih tampil). Pemakaian dicek dengan service
 * role setelah route memeriksa sesi dan izin.
 */
export async function deleteUnusedGalleryImage(url: string | null): Promise<void> {
  if (!url) return;
  const path = galleryObjectPath(url);
  if (!path) return;

  const supabase = createSupabaseAdminClient();
  const [gallery, hero, services, testimonials] = await Promise.all([
    supabase.from("gallery_items").select("before_url, after_url"),
    supabase.from("site_hero").select("image_url"),
    supabase.from("service_offerings").select("image_url"),
    supabase.from("testimonials").select("avatar_url"),
  ]);

  const error =
    gallery.error ?? hero.error ?? services.error ?? testimonials.error;
  if (error) {
    console.error("cek pemakaian gambar gagal:", error);
    return;
  }

  const used = isImageUrlUsedByContent(url, {
    gallery: gallery.data ?? [],
    hero: hero.data ?? [],
    services: services.data ?? [],
    testimonials: testimonials.data ?? [],
  });
  if (used) return;

  // Bucket publik tidak punya policy staf; hapus memakai service role setelah
  // route memeriksa sesi dan izin.
  const { error: removeError } = await supabase.storage
    .from(GALLERY_BUCKET)
    .remove([path]);

  if (removeError) console.error("hapus gambar galeri gagal:", removeError);
}
