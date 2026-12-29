import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * Chart ringan berbasis SVG/CSS. Tidak ada JavaScript klien:
 * komponen ini tetap aman dirender di server.
 */

export type Point = { label: string; value: number };

function maxOf(points: Point[]): number {
  return Math.max(1, ...points.map((point) => point.value));
}

export function Sparkline({
  points,
  className,
  tone = "var(--bjork-chart-primary)",
}: {
  points: Point[];
  className?: string;
  tone?: string;
}) {
  const width = 120;
  const height = 34;
  const max = maxOf(points);
  const step = points.length > 1 ? width / (points.length - 1) : width;
  const coords = points.map((point, index) => {
    const x = points.length > 1 ? index * step : width / 2;
    const y = height - 3 - (point.value / max) * (height - 6);
    return { x, y, point };
  });
  const line = coords
    .map(({ x, y }, index) => `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  const area = `${line} L${width} ${height} L0 ${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn("h-9 w-full overflow-visible", className)}
      role="img"
      aria-label={`Tren ${points.length} titik terakhir`}
      preserveAspectRatio="none"
    >
      <path d={area} fill={tone} opacity={0.12} />
      <path
        d={line}
        fill="none"
        stroke={tone}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {coords.length > 0 ? (
        <circle
          cx={coords[coords.length - 1].x}
          cy={coords[coords.length - 1].y}
          r={2.4}
          fill={tone}
        />
      ) : null}
    </svg>
  );
}

export type RankItem = {
  label: string;
  value: number;
  hint?: string;
  href?: string;
};

export function RankBars({
  items,
  formatValue = (value: number) => String(value),
  tone = "var(--bjork-chart-primary)",
  ariaLabel,
  className,
}: {
  items: RankItem[];
  formatValue?: (value: number) => string;
  tone?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul aria-label={ariaLabel} className={cn("space-y-2.5", className)}>
      {items.map((item) => {
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-2 text-[12px]">
              <span className="min-w-0 truncate text-[color:var(--bjork-text-medium)]">
                {item.label}
              </span>
              <span className="shrink-0 font-semibold tabular-nums">
                {formatValue(item.value)}
              </span>
            </span>
            <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[var(--bjork-surface-active)]">
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${Math.max(2, (item.value / max) * 100)}%`,
                  backgroundColor: tone,
                }}
              />
            </span>
            {item.hint ? (
              <span className="mt-0.5 block text-[10.5px] text-[color:var(--bjork-text-faint)]">
                {item.hint}
              </span>
            ) : null}
          </>
        );

        return (
          <li key={item.label}>
            {item.href ? (
              <Link
                href={item.href}
                className="block rounded-md transition-colors hover:bg-[var(--bjork-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bjork-accent)]"
              >
                {body}
              </Link>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ProgressBar({
  value,
  max,
  tone = "var(--bjork-chart-primary)",
  label,
}: {
  value: number;
  max: number;
  tone?: string;
  label?: string;
}) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bjork-surface-active)]"
      role="progressbar"
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{ width: `${ratio * 100}%`, backgroundColor: tone }}
      />
    </div>
  );
}

export function StatDelta({
  value,
  compareLabel = "periode sebelumnya",
}: {
  value: number | null;
  compareLabel?: string;
}) {
  if (value === null || !Number.isFinite(value)) {
    return (
      <span className="text-[11px] text-[color:var(--bjork-text-faint)]">
        Belum ada pembanding
      </span>
    );
  }
  const positive = value >= 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[11px] font-medium tabular-nums",
        positive ? "text-[var(--blk-success)]" : "text-[var(--blk-error)]",
      )}
    >
      {positive ? "▲" : "▼"} {Math.abs(value).toFixed(0)}% vs {compareLabel}
    </span>
  );
}

export function ChartEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="grid h-[140px] place-items-center rounded-xl border border-dashed border-[color:var(--bjork-border)] px-4 text-center text-[12px] text-[color:var(--bjork-text-muted)]">
      {children}
    </div>
  );
}
