"use client";

import { ExternalLink, Star } from "lucide-react";

import type { PublicTestimonial } from "@/components/home/testimonials";
import { Card, CardContent } from "@/components/ui/card";
import { Marquee } from "@/components/ui/marquee-01-utils/marquee";
import { cn } from "@/lib/utils";

function ReviewCard({ item }: { item: PublicTestimonial }) {
  return (
    <Card className="h-full w-[22rem] shrink-0 gap-0 border-line bg-white p-4 shadow-none">
      <CardContent className="flex flex-col gap-2 p-0">
        <div className="flex flex-row items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-electric/10 text-[11px] font-semibold text-electric">
            {item.name.charAt(0)}
          </span>
          <div className="flex min-w-0 flex-col">
            <p className="truncate text-sm font-medium text-ink">{item.name}</p>
            <p className="text-xs font-medium text-ink-soft">
              {item.source === "google_maps" ? "Google Maps" : "Website"}
            </p>
          </div>
        </div>

        <div
          aria-label={`${item.rating} dari 5 bintang`}
          className="flex items-center gap-1 text-electric"
        >
          {Array.from({ length: 5 }, (_, star) => (
            <Star
              key={star}
              aria-hidden="true"
              className={cn(
                "size-3.5",
                star < item.rating ? "fill-current" : "text-ink/20",
              )}
            />
          ))}
        </div>

        <p className="line-clamp-3 text-sm leading-relaxed text-ink-soft">
          {item.message}
        </p>

        {item.source_url ? (
          <a
            href={item.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-xs text-electric underline decoration-electric/20 underline-offset-2 hover:decoration-electric"
          >
            <ExternalLink aria-hidden="true" className="size-3" />
            Lihat di Google
          </a>
        ) : null}
      </CardContent>
    </Card>
  );
}

type TestimonialMarqueeProps = {
  items: PublicTestimonial[];
  className?: string;
  duration?: string;
};

/** Dua baris berlawanan arah; fade tepi dari `.marquee-mask`, berhenti saat hover/fokus. */
export function TestimonialMarquee({
  items,
  className,
  duration = "20s",
}: TestimonialMarqueeProps) {
  if (items.length === 0) return null;

  const half = Math.ceil(items.length / 2);
  const firstRow = items.slice(0, half);
  const secondRow = items.slice(half);

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <Marquee duration={duration}>
        {firstRow.map((item) => (
          <ReviewCard key={`${item.name}-${item.created_at}-a`} item={item} />
        ))}
      </Marquee>

      {secondRow.length > 0 ? (
        <Marquee reverse duration={duration}>
          {secondRow.map((item) => (
            <ReviewCard key={`${item.name}-${item.created_at}-b`} item={item} />
          ))}
        </Marquee>
      ) : null}
    </div>
  );
}

export default TestimonialMarquee;
