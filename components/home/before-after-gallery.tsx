"use client";

import Image from "next/image";
import ShinyText from "@/components/ShinyText";
import { Clock } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Section } from "@/components/ui/section";
import {
  filterGalleryCases,
  type BeforeAfterItem,
  type DeviceCategory,
} from "@/lib/site-content";
import { cn } from "@/lib/cn";

const CATEGORIES: Array<{ key: DeviceCategory; label: string }> = [
  { key: "all", label: "Semua Hasil Servis" },
  { key: "laptop", label: "Laptop" },
  { key: "hp", label: "Handphone" },
  { key: "pc", label: "PC & Motherboard" },
  { key: "printer", label: "Printer" },
];

function ComparisonCard({ item }: { item: BeforeAfterItem }) {
  const [sliderPos, setSliderPos] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback((clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
    setSliderPos(Math.round(percentage));
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updatePosition(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    updatePosition(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Abaikan jika pointer sudah tidak tertangkap
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      setSliderPos((prev) => Math.max(0, prev - 5));
    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      setSliderPos((prev) => Math.min(100, prev + 5));
    } else if (e.key === "Home") {
      e.preventDefault();
      setSliderPos(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setSliderPos(100);
    }
  };

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white transition-[border-color] hover:border-ink/25">
      {/* Area Visual Slider */}
      <div
        ref={containerRef}
        role="slider"
        aria-label={`Perbandingan servis ${item.title}`}
        aria-valuenow={sliderPos}
        aria-valuemin={0}
        aria-valuemax={100}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={cn(
          "relative aspect-[16/10] w-full select-none overflow-hidden bg-paper-deep cursor-ew-resize focus:outline-none focus:ring-2 focus:ring-electric",
          isDragging && "cursor-grabbing",
        )}
      >
        {/* Lapisan Sesudah (Background) */}
        <div className="absolute inset-0">
          <Image
            src={item.after.src}
            alt={item.after.alt}
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover"
          />
          <span className="absolute top-3 right-3 rounded-md bg-emerald-600/90 px-2.5 py-1 text-[11px] font-semibold text-white">
            Sesudah
          </span>
        </div>

        {/* Lapisan Sebelum (Foreground dengan Clip Path) */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
        >
          <Image
            src={item.before.src}
            alt={item.before.alt}
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover"
          />
          <span className="absolute top-3 left-3 rounded-md bg-amber-600/90 px-2.5 py-1 text-[11px] font-semibold text-white">
            Sebelum
          </span>
        </div>

        {/* Garis Pembagi Tengah & Handle Slider */}
        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-white"
          style={{ left: `${sliderPos}%` }}
        >
          <div className="absolute top-1/2 left-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-white text-electric">
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.5}
                d="M8 9l-3 3m0 0l3 3m-3-3h14m-3-3l3 3m0 0l-3 3"
              />
            </svg>
          </div>
        </div>

        {/* Instruksi Menggeser */}
        <div className="pointer-events-none absolute bottom-2.5 inset-x-0 text-center">
          <span className="rounded-full bg-ink/75 px-3 py-1 text-[10.5px] font-medium tracking-wide text-white">
            Geser slider untuk melihat perbandingan
          </span>
        </div>
      </div>

      {/* Kontrol Toggle Aksesibilitas */}
      <div className="flex items-center justify-between border-b border-line bg-paper px-4 py-2.5 text-xs text-ink-soft">
        <span className="text-[11px]">Posisi: {sliderPos}%</span>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setSliderPos(100)}
            className={cn(
              "rounded px-2 py-1 text-[11px] font-medium transition-colors",
              sliderPos === 100
                ? "bg-electric/10 text-navy font-semibold"
                : "text-ink-soft hover:text-ink",
            )}
          >
            Lihat Sebelum
          </button>
          <button
            type="button"
            onClick={() => setSliderPos(50)}
            className={cn(
              "rounded px-2 py-1 text-[11px] font-medium transition-colors",
              sliderPos === 50
                ? "bg-electric/10 text-navy font-semibold"
                : "text-ink-soft hover:text-ink",
            )}
          >
            50:50
          </button>
          <button
            type="button"
            onClick={() => setSliderPos(0)}
            className={cn(
              "rounded px-2 py-1 text-[11px] font-medium transition-colors",
              sliderPos === 0
                ? "bg-electric/10 text-navy font-semibold"
                : "text-ink-soft hover:text-ink",
            )}
          >
            Lihat Sesudah
          </button>
        </div>
      </div>

      {/* Rincian Kasus Servis */}
      <div className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] uppercase tracking-wider text-ink-soft">
            {item.deviceModel}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-electric/15 px-2.5 py-0.5 text-[11px] font-semibold text-navy">
            <Clock aria-hidden="true" className="h-3 w-3" />
            Selesai {item.duration}
          </span>
        </div>

        <h3 className="mt-2 text-lg font-bold text-ink">
          {item.title}
        </h3>

        <div className="mt-3 space-y-2 text-xs leading-relaxed text-ink-soft">
          <p>
            <strong className="text-ink">Kondisi Awal:</strong> {item.complaint}
          </p>
          <p>
            <strong className="text-ink">Solusi Teknisi:</strong> {item.solution}
          </p>
        </div>
      </div>
    </article>
  );
}

export function BeforeAfterGallery({ items }: { items: BeforeAfterItem[] }) {
  const [activeCategory, setActiveCategory] = useState<DeviceCategory>("all");
  const filtered = filterGalleryCases(items, activeCategory);

  return (
    <Section id="galeri-servis" tone="paper">
      <div className="container-page section-pad">
        <div className="max-w-3xl">
          <p className="text-[13px] font-semibold text-electric">
            Hasil Perbaikan Riil
          </p>
          <h2 className="display-lg mt-2 text-[clamp(1.8rem,3.2vw,2.6rem)] text-ink"><ShinyText>Galeri Sebelum & Sesudah Servis</ShinyText></h2>
          <p className="mt-3 text-[16px] leading-relaxed text-ink-soft">
            Lihat langsung hasil pengerjaan tim teknisi Nexora Data pada berbagai
            perangkat laptop, smartphone, motherboard PC, dan printer pelanggan.
          </p>
        </div>

        {/* Tab Filter Kategori */}
        <div
          role="tablist"
          aria-label="Filter kategori galeri servis"
          className="mt-8 flex flex-wrap gap-2"
        >
          {CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(cat.key)}
                className={cn(
                  "rounded-full px-4 py-2 text-xs font-semibold tracking-wide transition-[background-color,border-color,color]",
                  isActive
                    ? "bg-electric text-white"
                    : "border border-line bg-white text-ink-soft hover:border-ink/25 hover:text-ink",
                )}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Grid Kasus Before-After */}
        {filtered.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-line bg-white p-8 text-center text-ink-soft">
            Belum ada dokumentasi untuk kategori ini.
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {filtered.map((item) => (
              <ComparisonCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </div>
    </Section>
  );
}
