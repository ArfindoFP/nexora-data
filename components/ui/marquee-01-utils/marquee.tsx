"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface MarqueeProps extends React.HTMLAttributes<HTMLDivElement> {
  reverse?: boolean;
  pauseOnHover?: boolean;
}

export function Marquee({
  children,
  reverse = false,
  pauseOnHover = false,
  className,
  style,
  ...props
}: MarqueeProps) {
  const [width, setWidth] = React.useState(0);
  const [cloned, setCloned] = React.useState(false);

  const containerRef = React.useRef<HTMLDivElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setWidth(entry.contentRect.width);
      }
    });

    if (contentRef.current) {
      resizeObserver.observe(contentRef.current);
    }

    return () => resizeObserver.disconnect();
  }, []);

  React.useEffect(() => {
    if (contentRef.current && containerRef.current) {
      const contentWidth = contentRef.current.scrollWidth;
      const containerWidth = containerRef.current.offsetWidth;

      if (contentWidth < containerWidth * 2) {
        setCloned(true);
      } else {
        setCloned(false);
      }
    }
  }, [width]);

  const duration = React.useMemo(
    () => (style as Record<string, string>)?.["--duration"] ?? "20s",
    [style]
  );

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative w-full overflow-hidden",
        pauseOnHover && "hover:[&_[data-marquee-content]]:pause",
        className
      )}
      {...props}
    >
      <div
        ref={contentRef}
        className={cn(
          "flex whitespace-nowrap",
          reverse && "flex-row-reverse"
        )}
        style={{
          animationDuration: duration,
          animationName: reverse ? "marquee-right" : "marquee-left",
        } as Record<string, string>}
        data-marquee-content
      >
        {children}
        {cloned && <>{children}</>}
      </div>
    </div>
  );
}