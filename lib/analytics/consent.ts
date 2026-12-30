/**
 * Cookie consent management untuk Google Analytics.
 * User bisa opt-out dari tracking.
 */

"use client";

import { useEffect, useState } from "react";

const CONSENT_KEY = "nexora-analytics-consent";

export type ConsentStatus = "granted" | "denied" | null;

/**
 * Baca status consent dari localStorage (sync, safe untuk SSR).
 */
export function getConsentStatus(): ConsentStatus {
  if (typeof window === "undefined") return null;
  const value = localStorage.getItem(CONSENT_KEY);
  if (value === "granted" || value === "denied") return value;
  return null;
}

/**
 * Hook untuk manage consent state.
 * Return null sampai mount (hindari hydration mismatch).
 */
export function useCookieConsent() {
  const [consent, setConsentState] = useState<ConsentStatus>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount flag untuk hindari hydration mismatch
    setMounted(true);
    setConsentState(getConsentStatus());
  }, []);

  const setConsent = (status: "granted" | "denied") => {
    localStorage.setItem(CONSENT_KEY, status);
    setConsentState(status);
    // Emit custom event supaya GoogleAnalytics component bisa listen
    if (status === "granted") {
      window.dispatchEvent(new CustomEvent("nexora-consent-granted"));
    }
  };

  return { consent: mounted ? consent : null, setConsent };
}
