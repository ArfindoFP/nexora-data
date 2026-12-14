"use client";

import type { CSSProperties } from "react";

import { TestimonialMeta } from "@/components/home/testimonial-meta";
import type { PublicTestimonial } from "@/components/home/testimonials";

function MarqueeRow({
  items,
  direction,
}: {
  items: PublicTestimonial[];
  direction: "left" | "right";
}) {
  // Daftar diduplikasi agar geseran -50% menyambung tanpa jeda.
  const loop = [...items, ...items];

  return (
    <div className="marquee-mask">
      <div
        className="marquee-track"
        data-direction={direction}
        style={
          {
            "--marquee-duration": `${Math.max(40, items.length * 9)}s`,
          } as CSSProperties
        }
      >
        {loop.map((item, index) => (
          // Salinan kedua `inert`: tidak bisa di-tab dan tidak dibaca ganda.
          <figure
            key={`${item.name}-${item.created_at}-${index}`}
            inert={index >= items.length}
            className="w-[min(84vw,22rem)] shrink-0 rounded-2xl border border-line bg-white p-6"
          >
            <TestimonialMeta item={item} />
            <blockquote className="mt-3 line-clamp-5 text-[15px] leading-relaxed text-ink-soft">
              {item.message}
            </blockquote>
          </figure>
        ))}
      </div>
    </div>
  );
}

/** Roll semua testimoni disetujui: dua baris berlawanan arah, berhenti saat hover/fokus. */
export function TestimonialsMarquee({ items }: { items: PublicTestimonial[] }) {
  if (items.length < 3) return null;

  const even = items.filter((_, index) => index % 2 === 0);
  const odd = items.filter((_, index) => index % 2 === 1);

  return (
    <div className="mt-6 space-y-4">
      <MarqueeRow items={even} direction="left" />
      <MarqueeRow items={odd} direction="right" />
    </div>
  );
}
