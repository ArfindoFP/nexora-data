"use client"

import * as React from "react"
import { useEffect, useRef } from "react"
import { useGSAP } from "@gsap/react"
import { gsap } from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { Plus } from "lucide-react"

gsap.registerPlugin(ScrollTrigger, useGSAP)
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// at least 44 px tall wherever a finger taps it
const tap = "max-md:inline-flex max-md:min-h-11 max-md:items-center pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
const serif = "var(--font-display, var(--font-serif, ui-serif, Georgia, serif))"
const externalProps = (href: string) =>
  /^https?:\/\//.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {}

export type FooterColumn = {
  title: string;
  links: { label: string; href?: string; onClick?: () => void }[];
}

export interface WordmarkFooterProps extends React.HTMLAttributes<HTMLElement> {
  /** The product name: the wordmark top left and the large name at the bottom. */
  name: string
  /** Logo image shown top left instead of the text wordmark. */
  logo?: { src: string; width: number; height: number; alt?: string }
  /** The name in the © line. */
  legalName?: string
  year: number
  description?: string
  email?: string
  /** A status line or element, such as the live opening-hours status. */
  status?: React.ReactNode
  /** What screen readers call the footer navigation. */
  navLabel?: string
  columns: FooterColumn[]
  /** A small link at the end of the bottom line. */
  credit?: { label: string; href: string }
}

/**
 * A footer with a short description, link columns that fold on phones, and the product name set large,
 * fading into the background.
 */
export function WordmarkFooter({
  name,
  logo,
  legalName,
  year,
  description,
  email,
  status,
  navLabel = "Footer",
  columns,
  credit,
  className,
  ...props
}: WordmarkFooterProps) {
  const wordmarkRef = useRef<HTMLParagraphElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const frame = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  useGSAP(
    () => {
      const el = wordmarkRef.current;
      if (!el) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.fromTo(
        el,
        { autoAlpha: 0, y: 60 },
        {
          autoAlpha: 1,
          y: 0,
          ease: "power2.out",
          scrollTrigger: {
            trigger: el,
            start: "top bottom",
            end: "bottom bottom",
            scrub: 1,
          },
        },
      );
    },
    { scope: wordmarkRef },
  );

  return (
    <footer className={cn("relative overflow-hidden bg-paper text-ink", className)} {...props}>
      <div className="mx-auto grid w-full max-w-[1200px] gap-12 px-6 pt-16 pb-10 max-md:gap-6 max-md:pt-12 max-md:pb-6 md:grid-cols-12 md:px-10">
        <div className="md:col-span-5">
          {logo ? (
            <Image src={logo.src} alt={logo.alt ?? name} width={logo.width} height={logo.height} className="h-auto w-full max-w-[260px]" />
          ) : (
            <span className="block text-[25px] leading-none tracking-[-0.02em]" style={{ fontFamily: serif, fontWeight: 380 }}>
              {name}
            </span>
          )}
          {description && <p className="mt-4 max-w-[300px] text-[14px] leading-[22px] text-ink-soft">{description}</p>}
          {status && <div className="mt-6">{status}</div>}
        </div>
        <nav aria-label={navLabel} className="grid grid-cols-2 gap-8 max-md:hidden md:col-span-6 md:col-start-7 lg:grid-cols-3">
          {columns.map((col) => (
            <div key={col.title}>
              <p className="font-mono text-[11px] tracking-[0.14em] text-ink-soft/80 uppercase">{col.title}</p>
              <ul className="mt-4 grid gap-2.5 pointer-coarse:mt-2 pointer-coarse:gap-0">
                {col.links.map((l) => (
                  <li key={l.label}>
                    {l.onClick ? (
                      <button
                        type="button"
                        onClick={l.onClick}
                        className={cn("text-left text-[14px] text-ink-soft transition-colors hover:text-ink", tap)}
                      >
                        {l.label}
                      </button>
                    ) : (
                      <a href={l.href ?? "#"} {...externalProps(l.href ?? "#")} className={cn("text-[14px] text-ink-soft transition-colors hover:text-ink", tap)}>
                        {l.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        {/* phones: each column folds away; tap a heading to open it */}
        <nav aria-label={navLabel} className="-mx-4 grid gap-1 md:hidden">
          {columns.map((col) => (
            <details key={col.title} className="group rounded-2xl open:bg-ink/[0.03]">
              <summary className="flex h-14 cursor-pointer list-none items-center justify-between px-4 [&::-webkit-details-marker]:hidden">
                <span className="font-mono text-[12px] tracking-[0.14em] text-ink-soft uppercase">{col.title}</span>
                <Plus className="size-4 text-ink-soft/80 transition-transform duration-300 ease-out-expo group-open:rotate-45 motion-reduce:transition-none" strokeWidth={1.75} aria-hidden="true" />
              </summary>
              <ul className="px-4 pb-3">
                {col.links.map((l) => (
                  <li key={l.label}>
                    {l.onClick ? (
                      <button
                        type="button"
                        onClick={l.onClick}
                        className="block w-full py-3 text-left text-[15px] text-ink-soft"
                      >
                        {l.label}
                      </button>
                    ) : (
                      <a href={l.href ?? "#"} {...externalProps(l.href ?? "#")} className="block py-3 text-[15px] text-ink-soft">
                        {l.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </nav>
      </div>
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-2 px-6 pb-6 text-[13px] text-ink-soft/80 sm:flex-row sm:items-center sm:gap-6 md:px-10">
        <p className="font-mono tabular-nums">
          © {year} {legalName ?? name}
        </p>
        {email && (
          <a href={`mailto:${email}`} className={cn("hover:text-ink", tap)}>
            {email}
          </a>
        )}
        {credit && (
          <a href={credit.href} className={cn("hover:text-ink sm:ml-auto", tap)}>
            {credit.label}
          </a>
        )}
      </div>
      {/* the name, set large and fading into the background */}
      <p
        ref={wordmarkRef}
        aria-hidden="true"
        className="pointer-events-none -mb-[0.2em] text-center text-[clamp(96px,24vw,360px)] leading-[0.9] tracking-[-0.04em] text-transparent select-none [background-clip:text] [-webkit-background-clip:text] [background-image:linear-gradient(to_bottom,color-mix(in_oklab,var(--color-electric)_32%,transparent),transparent_85%))] max-md:text-[30vw]"
        style={{ fontFamily: serif, fontWeight: 340 }}
      >
        {name}
      </p>
    </footer>
  )
}

export default WordmarkFooter
