"use client";

import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/utils";

type MarqueeProps = {
  children: ReactNode;
  reverse?: boolean;
  duration?: string;
  /** Salinan tambahan per paruh agar track lebih lebar dari mask-nya. */
  copies?: number;
  className?: string;
};

/**
 * Dua paruh identik digeser -50% agar loop tanpa jeda; animasi + pause ada di globals.css.
 * Hanya paruh pertama yang terbaca screen reader dan bisa di-tab.
 */
export function Marquee({
  children,
  reverse = false,
  duration = "20s",
  copies = 1,
  className,
}: MarqueeProps) {
  const groups = Array.from(
    { length: Math.max(1, copies) * 2 },
    (_, index) => index,
  );

  return (
    <div className={cn("marquee-mask", className)}>
      <div
        className="marquee-track"
        data-direction={reverse ? "right" : "left"}
        style={{ "--marquee-duration": duration } as CSSProperties}
      >
        {groups.map((index) =>
          index === 0 ? (
            <div key={index} className="contents">
              {children}
            </div>
          ) : (
            <div key={index} aria-hidden="true" inert className="contents">
              {children}
            </div>
          ),
        )}
      </div>
    </div>
  );
}
