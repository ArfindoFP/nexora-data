"use client";

import { motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";

import { BrandWhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { spring } from "@/lib/motion";
import { site, waDefault } from "@/lib/site";

/** Tombol WhatsApp mengambang untuk tampilan HP; desktop sudah punya CTA di header. */
export function WhatsAppFab() {
  const pathname = usePathname();
  const reduce = useReducedMotion();

  if (pathname.startsWith("/selamat-datang")) return null;

  return (
    <motion.a
      href={waDefault}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Chat WhatsApp ${site.name}`}
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      whileHover={reduce ? undefined : { scale: 1.05 }}
      whileTap={reduce ? undefined : { scale: 0.94 }}
      transition={reduce ? { duration: 0 } : spring.snappy}
      className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 grid size-14 place-items-center rounded-full bg-[#25D366] text-white shadow-[0_12px_28px_-10px_rgba(37,211,102,0.7)] lg:hidden"
    >
      <BrandWhatsAppIcon size={28} />
    </motion.a>
  );
}
