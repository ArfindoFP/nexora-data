"use client";

import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/utils";

type MarqueeProps = {
  children: ReactNode;
  reverse?: boolean;
  duration?: string;
  className?: string;
};

/** Dua salinan daftar digeser -50% agar loop tanpa jeda; animasi + pause ada di globals.css. */
export function Marquee({
  children,
  reverse = false,
  duration = "20s",
  className,
}: MarqueeProps) {
  return (
    <div className={cn("marquee-mask", className)}>
      <div
        className="marquee-track"
        data-direction={reverse ? "right" : "left"}
        style={{ "--marquee-duration": duration } as CSSProperties}
      >
        {children}
        {/* Salinan kedua tidak dibaca screen reader dan tidak bisa di-tab. */}
        <div aria-hidden="true" inert className="contents">
          {children}
        </div>
      </div>
    </div>
  );
}
