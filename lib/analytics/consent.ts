/**
 * Cookie consent management untuk Google Analytics.
 * User bisa opt-out dari tracking.
 */

"use client";

import { useEffect, useState } from "react";

export const CONSENT_KEY = "nexora-analytics-consent";
export const CONSENT_VERSION = 1;
export const CONSENT_CHANGED_EVENT = "nexora-consent-changed";
export const CONSENT_OPEN_EVENT = "nexora-open-cookie-settings";

export type ConsentStatus = "granted" | "denied" | null;
export type ConsentDecision = Exclude<ConsentStatus, null>;

/**
 * Baca nilai consent dari localStorage. Menerima format lama "granted"/"denied"
 * sebagai versi 1; nilai versi lama dianggap belum memilih agar banner muncul lagi.
 */
export function parseConsentValue(
  value: string | null,
  version = CONSENT_VERSION,
): ConsentStatus {
  if (!value) return null;
  if (value === "granted" || value === "denied") {
    return version === 1 ? value : null;
  }
  const [status, valueVersion] = value.split(":");
  if (
    (status === "granted" || status === "denied") &&
    valueVersion === `v${version}`
  ) {
    return status;
  }
  return null;
}

export function formatConsentValue(
  status: ConsentDecision,
  version = CONSENT_VERSION,
): string {
  return `${status}:v${version}`;
}

/**
 * Baca status consent dari localStorage (sync, safe untuk SSR).
 */
export function getConsentStatus(): ConsentStatus {
  if (typeof window === "undefined") return null;
  try {
    return parseConsentValue(localStorage.getItem(CONSENT_KEY));
  } catch {
    return null;
  }
}

/**
 * Hook untuk manage consent state.
 * `ready` false sampai mount dan localStorage selesai dibaca, supaya "belum siap"
 * tidak dianggap sama dengan "belum memilih".
 */
export function useCookieConsent() {
  const [consent, setConsentState] = useState<ConsentStatus>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount flag untuk hindari hydration mismatch
    setReady(true);
    setConsentState(getConsentStatus());
  }, []);

  const setConsent = (status: ConsentDecision) => {
    try {
      localStorage.setItem(CONSENT_KEY, formatConsentValue(status));
    } catch {
      // Storage diblokir/penuh: pilihan tetap berlaku untuk sesi ini.
    }
    setConsentState(status);
    window.dispatchEvent(
      new CustomEvent<ConsentDecision>(CONSENT_CHANGED_EVENT, { detail: status }),
    );
  };

  return { consent: ready ? consent : null, ready, setConsent };
}
