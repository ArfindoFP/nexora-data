"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Marquee } from "@/components/ui/marquee-01-utils/marquee";
import type { PublicTestimonial } from "@/components/home/testimonials";

const ReviewCard = ({
  item,
}: {
  item: PublicTestimonial;
}) => {
  return (
    <Card className="relative h-full w-[22rem] cursor-pointer overflow-hidden border-border bg-white shadow-none p-4 flex-shrink-0">
      <CardContent className="p-0 flex flex-col gap-2">
        <div className="flex flex-row items-center gap-2">
          <div className="h-8 w-8 rounded-full bg-electric/10 flex items-center justify-center">
            <svg
              aria-hidden="true"
              className="h-4 w-4 text-electric"
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
            </svg>
          </div>
          <div className="flex flex-col min-w-0">
            <p className="text-sm font-medium text-ink truncate">{item.name}</p>
            <p className="text-xs font-medium text-ink-soft">
              {item.source === "google_maps" ? "Google Maps" : "Website"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 text-electric" aria-label={`${item.rating} dari 5 bintang`}>
          {Array.from({ length: 5 }, (_, i) => (
            <svg
              key={i}
              aria-hidden="true"
              className={i < item.rating ? "h-4 w-4 fill-current" : "h-4 w-4 text-ink/20"}
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              fill="none"
            >
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          ))}
        </div>
        <p className="text-sm line-clamp-3 text-ink-soft leading-relaxed">{item.message}</p>
        {item.source_url && (
          <a
            href={item.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-electric underline decoration-electric/20 underline-offset-1 hover:text-electric/70 mt-1 inline-flex items-center gap-1"
          >
            <svg aria-hidden="true" className="h-3 w-3" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} fill="none">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
            Lihat di Google
          </a>
        )}
      </CardContent>
    </Card>
  );
};

interface TestimonialMarqueeProps {
  items: PublicTestimonial[];
  className?: string;
  duration?: string;
}

export function TestimonialMarquee({
  items,
  className,
  duration = "20s",
}: TestimonialMarqueeProps) {
  if (items.length === 0) return null;

  const firstRow = items.slice(0, Math.ceil(items.length / 2));
  const secondRow = items.slice(Math.ceil(items.length / 2));

  return (
    <div className={className}>
      <Marquee pauseOnHover className="[--duration:{duration}]" style={{ "--duration": duration } as Record<string, string>}>
        {firstRow.map((item) => (
          <ReviewCard key={`${item.name}-${item.created_at}-1`} item={item} />
        ))}
      </Marquee>
      <Marquee reverse pauseOnHover className="[--duration:{duration}] mt-4" style={{ "--duration": duration } as Record<string, string>}>
        {secondRow.map((item) => (
          <ReviewCard key={`${item.name}-${item.created_at}-2`} item={item} />
        ))}
      </Marquee>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-white to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-1/4 bg-gradient-to-l from-white to-transparent" />
    </div>
  );
}

export default TestimonialMarquee;