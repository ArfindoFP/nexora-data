import { Star } from "lucide-react";

import type { PublicTestimonial } from "@/components/home/testimonials";

export const reviewDateFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
});

/** Bintang, nama tersamar, tanggal, dan sumber. Dipakai carousel sorotan dan marquee. */
export function TestimonialMeta({ item }: { item: PublicTestimonial }) {
  return (
    <>
      <div
        aria-label={`${item.rating} dari 5 bintang`}
        className="flex items-center gap-1 text-electric"
      >
        {Array.from({ length: 5 }, (_, star) => (
          <Star
            key={star}
            aria-hidden="true"
            className={
              star < item.rating
                ? "h-3.5 w-3.5 fill-current"
                : "h-3.5 w-3.5 text-ink/20"
            }
          />
        ))}
      </div>

      <figcaption className="mt-3 text-[13px] text-ink-soft">
        <span className="font-semibold text-ink">{item.name}</span>
        {" · "}
        <time dateTime={item.created_at}>
          {reviewDateFormat.format(new Date(item.created_at))}
        </time>
        {item.source_url ? (
          <>
            {" · "}
            <a
              href={item.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-ink/20 underline-offset-2 hover:text-ink"
            >
              Lihat di Google
            </a>
          </>
        ) : item.source === "google_maps" ? (
          " · Google Maps"
        ) : null}
      </figcaption>
    </>
  );
}
