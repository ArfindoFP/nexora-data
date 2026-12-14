"use client";

import { useEffect, useState } from "react";
import ShinyText from "@/components/ShinyText";

import { Reveal } from "@/components/reveal";
import { TestimonialMeta } from "@/components/home/testimonial-meta";
import { TestimonialsCarousel } from "@/components/home/testimonials-carousel";
import { TestimonialsMarquee } from "@/components/home/testimonials-marquee";
import { Section } from "@/components/ui/section";

export type PublicTestimonial = {
  name: string;
  rating: number;
  message: string;
  created_at: string;
  source: "situs" | "google_maps";
  source_url: string | null;
};

type TestimonialPayload = {
  featured: PublicTestimonial[];
  all: PublicTestimonial[];
};

const empty: TestimonialPayload = { featured: [], all: [] };

/** Sorotan (carousel) dan seluruh ulasan (marquee). Kosong = section disembunyikan. */
export function Testimonials() {
  const [payload, setPayload] = useState<TestimonialPayload | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/public/testimonials")
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { data?: TestimonialPayload } | null) => {
        if (!cancelled) setPayload(body?.data ?? empty);
      })
      .catch(() => {
        if (!cancelled) setPayload(empty);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!payload || (payload.all.length === 0 && payload.featured.length === 0)) {
    return null;
  }

  return (
    <Section tone="paper">
      <div className="container-page section-pad">
        <Reveal>
          <h2 className="display-lg text-[clamp(1.8rem,3.2vw,2.6rem)] text-ink">
            <ShinyText>Kata pelanggan</ShinyText>
          </h2>
        </Reveal>

        <TestimonialsCarousel items={payload.featured} />

        {payload.all.length < 3 ? (
          // Terlalu sedikit untuk marquee; tampilkan sebagai kartu biasa.
          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {payload.all.map((item) => (
              <figure
                key={`${item.name}-${item.created_at}`}
                className="rounded-2xl border border-line bg-white p-6"
              >
                <TestimonialMeta item={item} />
                <blockquote className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                  {item.message}
                </blockquote>
              </figure>
            ))}
          </div>
        ) : (
          <TestimonialsMarquee items={payload.all} />
        )}
      </div>
    </Section>
  );
}
