"use client";

import { ArrowLeft, ArrowRight, Star } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import type { PublicTestimonial } from "@/components/home/testimonials";
import { cn } from "@/lib/utils";

const AUTOPLAY_MS = 5000;

function Stars({ rating }: { rating: number }) {
  return (
    <div
      aria-label={`${rating} dari 5 bintang`}
      className="flex items-center gap-1 text-electric"
    >
      {Array.from({ length: 5 }, (_, star) => (
        <Star
          key={star}
          aria-hidden="true"
          className={cn(
            "size-4 md:size-5",
            star < rating ? "fill-current" : "text-ink/20",
          )}
        />
      ))}
    </div>
  );
}

function StackCard({ item }: { item: PublicTestimonial }) {
  return (
    <div className="flex h-full flex-col justify-between rounded-3xl border border-line bg-white p-6 shadow-xl">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-electric/10 text-sm font-semibold text-electric">
          {item.name.charAt(0)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{item.name}</p>
          <p className="text-xs text-ink-soft">
            {item.source === "google_maps" ? "Google Maps" : "Pelanggan"}
          </p>
        </div>
      </div>
      <Stars rating={item.rating} />
    </div>
  );
}

type CircularTestimonialsProps = {
  items: PublicTestimonial[];
  autoplay?: boolean;
};

/**
 * Sorotan tampil sebagai tumpukan kartu: satu aktif di tengah, tetangga kiri/kanan miring.
 * Tanpa foto karena ulasan Google tidak membawa avatar; identitas diwakili inisial.
 */
export function CircularTestimonials({
  items,
  autoplay = true,
}: CircularTestimonialsProps) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const [width, setWidth] = useState(0);
  const stackRef = useRef<HTMLDivElement>(null);

  const total = items.length;
  const activeIndex = total ? active % total : 0;
  const current = items[activeIndex];

  // Lebar tumpukan menentukan jarak antar-kartu.
  useEffect(() => {
    const element = stackRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.offsetWidth));
    observer.observe(element);
    setWidth(element.offsetWidth);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!autoplay || reduce || total < 2) return;
    const timer = window.setInterval(
      () => setActive((value) => value + 1),
      AUTOPLAY_MS,
    );
    return () => window.clearInterval(timer);
  }, [autoplay, reduce, total]);

  if (!current) return null;

  const go = (step: number) => setActive((value) => value + step + total);
  const gap = Math.min(86, Math.max(28, width * 0.06));
  const lift = gap * 0.8;

  function cardStyle(index: number): CSSProperties {
    const transition = reduce
      ? { transition: "none" }
      : { transition: "all 800ms cubic-bezier(.4,2,.3,1)" };
    const isActive = index === activeIndex;
    const isLeft = total > 1 && (activeIndex - 1 + total) % total === index;
    const isRight = total > 1 && (activeIndex + 1) % total === index;

    if (isActive) {
      return {
        ...transition,
        zIndex: 3,
        opacity: 1,
        transform: "translateX(0) translateY(0) scale(1) rotateY(0deg)",
      };
    }
    if (isLeft) {
      return {
        ...transition,
        zIndex: 2,
        opacity: 1,
        transform: `translateX(-${gap}px) translateY(-${lift}px) scale(.85) rotateY(15deg)`,
      };
    }
    if (isRight) {
      return {
        ...transition,
        zIndex: 2,
        opacity: 1,
        transform: `translateX(${gap}px) translateY(-${lift}px) scale(.85) rotateY(-15deg)`,
      };
    }
    return { ...transition, zIndex: 1, opacity: 0, pointerEvents: "none" };
  }

  return (
    <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
      <div
        ref={stackRef}
        className="relative h-64 sm:h-72 md:h-80"
        style={{ perspective: "1000px" }}
      >
        {items.map((item, index) => (
          <div
            key={`${item.name}-${item.created_at}`}
            className="absolute inset-0"
            style={cardStyle(index)}
          >
            <StackCard item={item} />
          </div>
        ))}
      </div>

      <div className="flex flex-col">
        <div aria-live="polite" className="min-h-44 md:min-h-48">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeIndex}
              initial={reduce ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -16 }}
              transition={{ duration: 0.3, ease: "easeInOut" }}
            >
              <Stars rating={current.rating} />
              <p className="mt-4 text-[17px] leading-relaxed text-ink md:text-lg">
                {reduce
                  ? current.message
                  : current.message.split(" ").map((word, index) => (
                      <motion.span
                        key={`${index}-${word}`}
                        initial={{ opacity: 0, filter: "blur(8px)", y: 4 }}
                        animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
                        transition={{
                          duration: 0.22,
                          ease: "easeInOut",
                          delay: 0.02 * index,
                        }}
                        className="inline-block"
                      >
                        {word}&nbsp;
                      </motion.span>
                    ))}
              </p>
              {current.source_url ? (
                <a
                  href={current.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-block text-xs text-electric underline decoration-electric/20 underline-offset-2 hover:decoration-electric"
                >
                  Lihat di Google
                </a>
              ) : null}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-8 flex items-center gap-3">
          <button
            type="button"
            aria-label="Ulasan sebelumnya"
            onClick={() => go(-1)}
            className="grid size-11 place-items-center rounded-full bg-ink text-paper transition-colors duration-200 hover:bg-electric focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <ArrowLeft aria-hidden="true" className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Ulasan berikutnya"
            onClick={() => go(1)}
            className="grid size-11 place-items-center rounded-full bg-ink text-paper transition-colors duration-200 hover:bg-electric focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <ArrowRight aria-hidden="true" className="size-5" />
          </button>
          <p className="ml-1 text-xs tabular-nums text-ink-soft">
            {activeIndex + 1} / {total}
          </p>
        </div>
      </div>
    </div>
  );
}
