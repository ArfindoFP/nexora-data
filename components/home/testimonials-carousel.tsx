"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";

import { TestimonialMeta } from "@/components/home/testimonial-meta";
import type { PublicTestimonial } from "@/components/home/testimonials";

/**
 * Sorotan tampil satu per satu. Tanpa autoplay: pembaca yang menentukan,
 * dan `prefers-reduced-motion` tidak perlu dikecualikan.
 */
export function TestimonialsCarousel({ items }: { items: PublicTestimonial[] }) {
  const [active, setActive] = useState(0);

  if (items.length === 0) return null;

  const index = active % items.length;
  const go = (step: number) =>
    setActive((current) => (current + step + items.length) % items.length);

  return (
    <div className="mt-10">
      <div className="overflow-hidden rounded-3xl">
        <div
          className="flex transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {items.map((item) => (
            <figure
              key={`${item.name}-${item.created_at}`}
              className="w-full shrink-0 rounded-3xl border border-line bg-white p-8 md:p-10"
            >
              <TestimonialMeta item={item} />
              <blockquote className="mt-4 text-[17px] leading-relaxed text-ink md:text-lg">
                {item.message}
              </blockquote>
            </figure>
          ))}
        </div>
      </div>

      {items.length > 1 ? (
        <div className="mt-4 flex items-center justify-center gap-3">
          <button
            type="button"
            aria-label="Ulasan sebelumnya"
            onClick={() => go(-1)}
            className="rounded-full border border-line bg-white p-2 text-ink transition-colors hover:text-electric focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          </button>

          {items.map((item, dot) => (
            <button
              key={`${item.name}-${item.created_at}-dot`}
              type="button"
              aria-label={`Ulasan ${dot + 1}`}
              aria-current={dot === index ? "true" : undefined}
              onClick={() => setActive(dot)}
              className={
                dot === index
                  ? "h-2 w-6 rounded-full bg-electric transition-all"
                  : "h-2 w-2 rounded-full bg-ink/20 transition-all hover:bg-ink/40"
              }
            />
          ))}

          <button
            type="button"
            aria-label="Ulasan berikutnya"
            onClick={() => go(1)}
            className="rounded-full border border-line bg-white p-2 text-ink transition-colors hover:text-electric focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
          >
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
