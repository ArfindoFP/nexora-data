"use client";

import { Home, Menu, Receipt, ScanSearch, Wrench, X } from "lucide-react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { ease } from "@/lib/motion";

const LABEL_WIDTH = 64;

const dropupItems = [
  { href: "/kontak", label: "Kontak" },
  { href: "/booking", label: "Booking" },
  { href: "/faq", label: "FAQ" },
  { href: "/cek-status", label: "Cek Servis" },
  { href: "/cek-status#garansi", label: "Cek Garansi" },
  { href: "/cek-status#testimoni", label: "Kirim Testimoni" },
];

const tabs = [
  { href: "/", label: "Beranda", icon: Home },
  { href: "/layanan", label: "Layanan", icon: Wrench },
  { href: null, label: "Menu", icon: Menu, isMenu: true },
  { href: "/tarif", label: "Tarif", icon: Receipt },
  { href: "/tentang", label: "Tentang", icon: ScanSearch },
];

function ActiveLabel({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <motion.span
      initial={false}
      animate={{ width: active ? LABEL_WIDTH : 0, opacity: active ? 1 : 0, marginLeft: active ? 6 : 0 }}
      transition={{ width: { type: "spring", stiffness: 350, damping: 32 }, opacity: { duration: 0.19 }, marginLeft: { duration: 0.19 } }}
      className="overflow-hidden whitespace-nowrap text-[11px] font-semibold leading-none"
    >
      {children}
    </motion.span>
  );
}

export function SiteNavMobile() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setOpen(false), 0);
    return () => window.clearTimeout(id);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest("[data-bottom-dropup]")) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (pathname.startsWith("/selamat-datang")) return null;

  return (
    <>
      <AnimatePresence>
        {open ? (
          <motion.div
            data-bottom-dropup
            initial={{ opacity: 0, scale: 0.86, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 8 }}
            transition={{ duration: 0.24, ease: ease.out }}
            style={{ transformOrigin: "bottom center" }}
            className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] mx-auto w-[calc(100vw-1.5rem)] max-w-sm rounded-2xl border border-line bg-white p-2 shadow-[0_20px_40px_-18px_rgba(6,16,36,0.45)]"
          >
            <motion.ul
              initial="hidden"
              animate="show"
              variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
              className="flex flex-col"
            >
              {dropupItems.map((item) => (
                <motion.li
                  key={item.href}
                  variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }}
                  transition={{ duration: 0.18, ease: ease.out }}
                >
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 items-center rounded-xl px-3 text-[15px] font-medium text-ink transition-colors hover:bg-paper-deep"
                  >
                    {item.label}
                  </Link>
                </motion.li>
              ))}
            </motion.ul>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <nav
        aria-label="Navigasi utama"
        className="fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 mx-auto flex h-12 w-fit max-w-[calc(100vw-1.5rem)] items-center gap-0.5 rounded-full border border-line bg-white/95 p-1.5 shadow-[0_16px_36px_-18px_rgba(6,16,36,0.45)] backdrop-blur-xl lg:hidden"
      >
        {tabs.map((tab) => {
          if (tab.isMenu) {
            return (
              <button
                key="menu"
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                aria-label={open ? "Tutup menu" : "Buka menu"}
                className={cn(
                  "press flex h-11 min-w-0 items-center rounded-full px-2.5",
                  open ? "bg-electric/10 text-electric" : "text-ink-soft hover:text-ink",
                )}
              >
                {open ? <X className="h-5 w-5 shrink-0" /> : <Menu className="h-5 w-5 shrink-0" />}
              </button>
            );
          }

          const active = pathname === tab.href;
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href!}
              aria-current={active ? "page" : undefined}
              className={cn(
                "press flex h-11 min-w-0 items-center rounded-full px-2.5",
                active ? "bg-electric/10 text-electric" : "text-ink-soft hover:text-ink",
              )}
            >
              <Icon
                aria-hidden="true"
                strokeWidth={active ? 2.2 : 1.7}
                className="h-5 w-5 shrink-0"
              />
              <ActiveLabel active={active}>{tab.label}</ActiveLabel>
            </Link>
          );
        })}
      </nav>
    </>
  );
}