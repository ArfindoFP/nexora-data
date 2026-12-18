"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ComponentPropsWithRef } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";

type ArrowFillButtonProps = ComponentPropsWithRef<"a"> & {
  href: string;
  btnText?: string;
  /** Warna mengikuti latar tempat tombol duduk, sama seperti `Section`. */
  tone?: "on-light" | "on-dark" | "on-blue";
};

const tones = {
  "on-light": {
    border: "border-electric text-electric",
    fill: "bg-electric",
    label: "group-hover:text-white group-focus-visible:text-white group-active:text-white",
    pressedLabel: "text-white",
  },
  "on-dark": {
    border: "border-electric-soft text-electric-soft",
    fill: "bg-electric",
    label: "group-hover:text-white group-focus-visible:text-white group-active:text-white",
    pressedLabel: "text-white",
  },
  "on-blue": {
    border: "border-white text-white",
    fill: "bg-white",
    label: "group-hover:text-navy group-focus-visible:text-navy group-active:text-navy",
    pressedLabel: "text-navy",
  },
} as const;

export default function ArrowFillButton({
  btnText = "Hover me",
  tone = "on-light",
  className,
  href,
  onClick,
  ...props
}: ArrowFillButtonProps) {
  const [pressed, setPressed] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const router = useRouter();
  const resetTimer = useRef<number | null>(null);
  const palette = tones[tone];

  useEffect(() => {
    const mq = window.matchMedia("(hover: none)");
    const sync = () => setIsTouch(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
      if (resetTimer.current) clearTimeout(resetTimer.current);
    };
  }, []);

  const isExternal = /^https?:/i.test(href);

  const classes = cn(
    "press group relative inline-flex min-w-0 select-none items-center overflow-hidden rounded-full border-2 py-3 px-5 touch-manipulation max-w-[calc(100vw-2rem)] sm:max-w-none",
    "text-[15px] font-semibold",
    palette.border,
    className,
  );

  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isTouch =
      typeof window !== "undefined" &&
      window.matchMedia("(hover: none)").matches;

    // Desktop dan reduced-motion: biarkan navigasi default.
    if (!isTouch || reducedMotion) return;

    event.preventDefault();
    setPressed(true);
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setPressed(false), 320);
    window.setTimeout(() => {
      if (isExternal) {
        window.open(href, "_blank", "noopener,noreferrer");
      } else {
        router.push(href);
      }
    }, 260);
  };

  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0",
          palette.fill,
          pressed
            ? "[clip-path:circle(150%_at_0.75rem_50%)]"
            : "[clip-path:circle(4px_at_0.75rem_50%)]",
          "transition-[clip-path] duration-500 ease-out motion-reduce:transition-none",
          !isTouch && "group-hover:[clip-path:circle(150%_at_0.75rem_50%)]",
          !isTouch && "group-active:[clip-path:circle(150%_at_0.75rem_50%)]",
          !isTouch && "group-focus-visible:[clip-path:circle(150%_at_0.75rem_50%)]",
        )}
      />

      <span
        className={cn(
          "relative z-10 inline-flex items-center gap-2",
          "transition-colors duration-300 motion-reduce:transition-none",
          pressed ? palette.pressedLabel : palette.label,
        )}
      >
        <span className="truncate">{btnText}</span>
        <span
          aria-hidden="true"
          className={cn(
            "shrink-0 overflow-hidden",
            "transition-[width,opacity] duration-300",
            "w-5 opacity-100",
            !isTouch && "group-hover:w-6 group-hover:opacity-100",
            !isTouch && "group-active:w-6 group-active:opacity-100",
            !isTouch && "group-focus-visible:w-6 group-focus-visible:opacity-100",
            "motion-reduce:transition-none",
          )}
        >
          <ArrowRight className="h-5 w-5" />
        </span>
      </span>
    </>
  );

  if (isExternal) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={classes}
        onClick={handleClick}
        {...props}
      >
        {content}
      </a>
    );
  }

  return (
    <Link href={href} className={classes} onClick={handleClick} {...props}>
      {content}
    </Link>
  );
}