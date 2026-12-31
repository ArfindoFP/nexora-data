/**
 * Banner cookie consent untuk Google Analytics.
 * Muncul first visit, opt-out pattern.
 */

"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  CONSENT_OPEN_EVENT,
  getConsentStatus,
  useCookieConsent,
} from "@/lib/analytics/consent";
import Link from "next/link";

export function CookieConsentBanner() {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const { ready, setConsent } = useCookieConsent();
  const [show, setShow] = useState(false);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!ready || isAdmin) return;
    // Inisialisasi hanya saat status storage siap; perubahan consent dari klik
    // ditangani tombol supaya animasi keluar tetap jalan.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sinkronisasi status awal consent
    setShow(getConsentStatus() === null);
  }, [ready, isAdmin]);

  useEffect(() => {
    const handleOpen = () => {
      if (isAdmin) return;
      setExiting(false);
      setShow(true);
    };
    window.addEventListener(CONSENT_OPEN_EVENT, handleOpen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, handleOpen);
  }, [isAdmin]);

  const handleAccept = () => {
    setConsent("granted"); // Save dulu ke localStorage sebelum animasi
    setExiting(true);
    setTimeout(() => {
      setShow(false);
    }, 300);
  };

  const handleDeny = () => {
    setConsent("denied"); // Save dulu ke localStorage sebelum animasi
    setExiting(true);
    setTimeout(() => {
      setShow(false);
    }, 300);
  };

  if (isAdmin || !show) return null;

  return (
    <div
      role="region"
      aria-label="Persetujuan cookie"
      className={`fixed z-50 border backdrop-blur-lg transition-opacity duration-300 motion-reduce:transition-none max-md:inset-x-0 max-md:bottom-0 max-md:border-t max-md:border-x-0 max-md:border-b-0 max-md:shadow-[0_-4px_24px_rgba(0,0,0,0.3)] md:bottom-8 md:right-8 md:w-[420px] md:rounded-2xl md:border-white/[0.08] md:shadow-[0_8px_32px_rgba(0,0,0,0.4)] ${
        exiting ? "opacity-0" : "opacity-100 animate-slide-up"
      }`}
      style={{ backgroundColor: "rgba(6, 16, 36, 0.85)" }}
    >
      <div className="px-6 py-4 max-md:container-page md:px-5 md:py-5">
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-[14px] leading-relaxed text-dim">
              Kami menggunakan Google Analytics untuk meningkatkan layanan. Data
              hanya untuk statistik, tidak dijual.{" "}
              <Link
                href="/kebijakan-privasi"
                className="underline decoration-dim/40 underline-offset-2 transition-colors hover:text-electric-soft hover:decoration-electric-soft/60"
              >
                Kebijakan Privasi
              </Link>
            </p>
          </div>

          <div className="flex flex-col gap-2 max-md:w-full md:flex-row md:items-center md:gap-3">
            <button
              onClick={handleDeny}
              className="rounded-md border border-white/20 px-5 py-2.5 text-[14px] font-medium text-dim transition-colors hover:border-white/30 hover:bg-white/5"
              type="button"
            >
              Tolak
            </button>
            <button
              onClick={handleAccept}
              className="rounded-md bg-electric px-5 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-electric-soft"
              type="button"
            >
              Setuju
            </button>
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes slide-up {
          from {
            transform: translateY(100%);
          }
          to {
            transform: translateY(0);
          }
        }
        @keyframes slide-up-corner {
          from {
            transform: translate(100%, 100%);
          }
          to {
            transform: translate(0, 0);
          }
        }
        .animate-slide-up {
          animation: slide-up 400ms ease-out;
        }
        @media (min-width: 768px) {
          .animate-slide-up {
            animation: slide-up-corner 400ms ease-out;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-slide-up {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
}
