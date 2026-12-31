"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { isTrackedPath, eventNameFromHref, trackEvent } from "@/lib/analytics/tracking";
import { CONSENT_CHANGED_EVENT, getConsentStatus } from "@/lib/analytics/consent";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Pasang gtag hanya setelah pengguna membuka halaman publik. Area admin dan
 * gerbang sambutan tidak pernah memuat script ini saat dibuka langsung.
 */
export function GoogleAnalytics({
  measurementId,
}: {
  measurementId: string | null;
}) {
  const pathname = usePathname();
  const allowed = measurementId !== null && isTrackedPath(pathname);
  const [enabled, setEnabled] = useState(false);
  const [consentGranted, setConsentGranted] = useState(false);
  const initialized = useRef(false);
  const lastPathname = useRef<string | null>(null);

  // Cek consent status saat mount dan listen perubahan consent (grant/deny)
  useEffect(() => {
    const status = getConsentStatus();
    if (status === "granted") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- initial consent state dari localStorage
      setConsentGranted(true);
    }

    const handleConsentChanged = (event: Event) => {
      const status = (event as CustomEvent<"granted" | "denied">).detail;
      setConsentGranted(status === "granted");
    };

    window.addEventListener(CONSENT_CHANGED_EVENT, handleConsentChanged);
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, handleConsentChanged);
  }, []);

  // Flag resmi GA untuk menghentikan pengukuran saat consent ditolak/ditarik.
  useEffect(() => {
    if (!measurementId) return;
    const disableKey = `ga-disable-${measurementId}`;
    (window as unknown as Record<string, unknown>)[disableKey] = !consentGranted;
  }, [consentGranted, measurementId]);

  useEffect(() => {
    if (!allowed || !measurementId || !consentGranted) return;

    if (!enabled) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- script dimuat sekali saat pertama kali path publik dibuka
      setEnabled(true);
    }

    if (!initialized.current) {
      window.dataLayer = window.dataLayer || [];
      const setup =
        window.gtag ??
        function gtag() {
          // gtag.js membaca Arguments object dari dataLayer, bukan array biasa.
          // eslint-disable-next-line prefer-rest-params
          window.dataLayer?.push(arguments);
        };
      window.gtag = setup;
      initialized.current = true;
      setup("js", new Date());
      setup("config", measurementId, { send_page_view: false });
    }

    const gtag = window.gtag;
    if (!gtag) return;

    if (lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    gtag("event", "page_view", {
      page_path: pathname,
      page_location: window.location.href,
      page_title: document.title,
    });
  }, [allowed, enabled, measurementId, pathname, consentGranted]);

  useEffect(() => {
    if (!allowed || !enabled || !consentGranted) return;

    function handleClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const name = eventNameFromHref(anchor.href);
      if (name) trackEvent(name, { link_url: anchor.href });
    }

    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, [allowed, enabled, consentGranted]);

  if (!enabled || !measurementId) return null;

  return (
    <Script
      id="nx-ga-script"
      src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
      strategy="afterInteractive"
    />
  );
}
