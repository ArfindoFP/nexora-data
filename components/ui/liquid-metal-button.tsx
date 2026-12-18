"use client";

import type { ComponentPropsWithRef, ReactNode, Ref } from "react";
import { useState } from "react";
import { LiquidMetal } from "@paper-design/shaders-react";
import { ArrowRight } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { cn } from "@/lib/cn";

type LiquidMetalButtonProps = Omit<
  ComponentPropsWithRef<"button"> & ComponentPropsWithRef<"a">,
  "href" | "ref"
> & {
  label?: string;
  /** "text" = pill dengan label, "icon" = tombol bulat berisi ikon */
  viewMode?: "text" | "icon";
  icon?: ReactNode;
  colorBack?: string;
  colorTint?: string;
  speed?: number;
  /** ketebalan border metalik (px) */
  borderWidth?: number;
  /** warna isi pill; hijau WhatsApp butuh labelClassName="text-ink" */
  fill?: string;
  labelClassName?: string;
  /** ada href = dirender sebagai <a>, bukan <button> */
  href?: string;
  ref?: Ref<HTMLButtonElement>;
};

/**
 * Border logam cair berbasis WebGL. Shader hanya jalan di klien (mount lewat
 * useEffect) dan membeku total saat speed=0, jadi aman untuk SSR dan reduced
 * motion. Fokus memakai outline global `:focus-visible`, jangan dimatikan.
 */
export function LiquidMetalButton({
  label = "Get Started",
  viewMode = "text",
  icon,
  colorBack = "#8a8a8e",
  colorTint = "#ffffff",
  speed = 0.5,
  borderWidth = 2,
  fill = "#0a0a0a",
  labelClassName,
  className,
  disabled,
  href,
  type = "button",
  ref,
  ...props
}: LiquidMetalButtonProps) {
  const [active, setActive] = useState(false);
  const reduceMotion = useReducedMotion();
  const isIcon = viewMode === "icon";
  const animate = active && !reduceMotion;

  const content = (
    <>
      {/* Layer shader jadi border karena layer dalam menutupi tengahnya */}
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-0 transition-[filter] duration-300",
          animate && "brightness-125",
        )}
      >
        <LiquidMetal
          width="100%"
          height="100%"
          style={{ width: "100%", height: "100%" }}
          colorBack={colorBack}
          colorTint={colorTint}
          shape="none"
          repetition={2}
          softness={0.1}
          shiftRed={0.3}
          shiftBlue={0.3}
          distortion={animate ? 0.14 : 0.07}
          contour={0.4}
          angle={70}
          speed={reduceMotion ? 0 : animate ? speed * 2 : speed}
          scale={1}
        />
      </span>

      <span
        aria-hidden="true"
        className="absolute rounded-full"
        style={{ inset: borderWidth, backgroundColor: fill }}
      />

      <span
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full bg-gradient-to-b from-white/10 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
        style={{ inset: borderWidth }}
      />

      <span
        className={cn(
          "relative z-10 flex items-center gap-2 text-sm font-medium text-neutral-100",
          labelClassName,
        )}
      >
        {isIcon ? (
          (icon ?? <ArrowRight className="h-5 w-5" />)
        ) : (
          <>
            {label}
            {icon ?? (
              <ArrowRight className="h-4 w-4 transition-transform duration-200 ease-out-expo group-hover:translate-x-0.5" />
            )}
          </>
        )}
      </span>
    </>
  );

  const classes = cn(
    "group press relative inline-flex select-none items-center justify-center overflow-hidden rounded-full",
    "disabled:pointer-events-none disabled:opacity-50",
    isIcon ? "h-12 w-12" : "h-[var(--lm-h,3.25rem)] px-[var(--lm-px,1.5rem)]",
    className,
  );

  const handlers = {
    onMouseEnter: () => setActive(true),
    onMouseLeave: () => setActive(false),
    onFocus: () => setActive(true),
    onBlur: () => setActive(false),
  };

  if (href) {
    return (
      <a
        // ref bertipe button; satu-satunya pemakai anchor adalah tautan WhatsApp
        ref={ref as Ref<HTMLAnchorElement>}
        href={disabled ? undefined : href}
        aria-disabled={disabled || undefined}
        className={classes}
        {...handlers}
        {...props}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      className={classes}
      {...handlers}
      {...props}
    >
      {content}
    </button>
  );
}
