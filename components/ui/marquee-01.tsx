"use client";

import Image from "next/image";
import { ExternalLink, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { PublicTestimonial } from "@/components/home/testimonials";
import { Card, CardContent } from "@/components/ui/card";
import { Marquee } from "@/components/ui/marquee-01-utils/marquee";
import { marqueeCopies, marqueeDuration } from "@/lib/public/marquee";
import { cn } from "@/lib/utils";

function ReviewCard({ item }: { item: PublicTestimonial }) {
  const [photoFailed, setPhotoFailed] = useState(false);

  return (
    <Card className="h-full w-[22rem] shrink-0 gap-0 border-line bg-white p-4 shadow-none">
      <CardContent className="flex flex-col gap-2 p-0">
        <div className="flex flex-row items-center gap-2">
          {item.avatar_url && !photoFailed ? (
            <Image
              src={item.avatar_url}
              alt=""
              width={32}
              height={32}
              className="size-8 shrink-0 rounded-full border border-line object-cover"
              onError={() => setPhotoFailed(true)}
            />
          ) : (
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-electric/10 text-[11px] font-semibold text-electric">
              {item.name.charAt(0)}
            </span>
          )}
          <div className="flex min-w-0 flex-col">
            <p className="truncate text-sm font-medium text-ink">{item.name}</p>
            <p className="text-xs font-medium text-ink-soft">
              {item.source === "google_maps" ? "Google Maps" : "Website"}
            </p>
          </div>
        </div>

        <div
          role="img"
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
};

/**
 * Dua baris berlawanan arah, melebar sampai tepi layar. Jumlah salinan dan durasi
 * mengikuti lebar mask supaya tidak ada ruang kosong dan kecepatan tetap.
 */
export function TestimonialMarquee({
  items,
  className,
}: TestimonialMarqueeProps) {
  const [viewportWidth, setViewportWidth] = useState(0);
  const maskRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = maskRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setViewportWidth(element.offsetWidth),
    );
    observer.observe(element);
    setViewportWidth(element.offsetWidth);
    return () => observer.disconnect();
  }, []);

  if (items.length === 0) return null;

  const half = Math.ceil(items.length / 2);
  const rows = [items.slice(0, half), items.slice(half)].filter(
    (row) => row.length > 0,
  );

  return (
    <div ref={maskRef} className={cn("flex flex-col gap-4", className)}>
      {rows.map((row, index) => {
        const copies = marqueeCopies(row.length, viewportWidth);

        return (
          <Marquee
            key={index}
            reverse={index === 1}
            copies={copies}
            duration={marqueeDuration(row.length * copies)}
          >
            {row.map((item) => (
              <ReviewCard key={`${item.name}-${item.created_at}`} item={item} />
            ))}
          </Marquee>
        );
      })}
    </div>
  );
}

export default TestimonialMarquee;
