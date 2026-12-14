"use client";

import { useEffect, useState } from "react";
import ShinyText from "@/components/ShinyText";

import { Reveal } from "@/components/reveal";
import { CircularTestimonials } from "@/components/ui/circular-testimonials";
import { TestimonialMarquee } from "@/components/ui/marquee-01";
import { Section } from "@/components/ui/section";

export type PublicTestimonial = {
  name: string;
  rating: number;
  message: string;
  created_at: string;
  source: "situs" | "google_maps";
  source_url: string | null;
  avatar_url: string | null;
};

type TestimonialPayload = {
  featured: PublicTestimonial[];
  all: PublicTestimonial[];
};

const empty: TestimonialPayload = { featured: [], all: [] };

/** Sorotan (kartu tumpuk) dan seluruh ulasan (marquee). Kosong = section disembunyikan. */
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
      <div className="pt-20 pb-20 md:pt-28 md:pb-28">
        <div className="container-page">
          <Reveal>
            <h2 className="display-lg text-[clamp(1.8rem,3.2vw,2.6rem)] text-ink">
              <ShinyText>Kata pelanggan</ShinyText>
            </h2>
          </Reveal>

          {payload.featured.length > 0 ? (
            <div className="mt-10">
              <h3 className="mb-6 text-lg font-semibold text-ink">Sorotan</h3>
              <CircularTestimonials items={payload.featured} />
            </div>
          ) : null}
        </div>

        {/* Marquee sengaja di luar container-page agar menyentuh tepi layar. */}
        {payload.all.length > 0 ? (
          <div className="mt-14">
            <h3 className="container-page mb-6 text-lg font-semibold text-ink">
              Semua Ulasan
            </h3>
            <TestimonialMarquee items={payload.all} />
          </div>
        ) : null}
      </div>
    </Section>
  );
}