const MEASUREMENT_ID = /^G-[A-Z0-9]{4,}$/;
const PROPERTY_ID = /^\d+$/;

/** Measurement ID publik dari GA4; null bila kosong atau formatnya salah. */
export function getGaMeasurementId(): string | null {
  const value = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "";
  return MEASUREMENT_ID.test(value) ? value : null;
}

export type Ga4Config = {
  propertyId: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
};

/**
 * Kredensial server GA4 Data API lewat OAuth refresh token. Null bila ada
 * env yang kosong atau property ID bukan angka. Tidak pernah melempar.
 */
export function getGa4Config(): Ga4Config | null {
  const propertyId = process.env.GA4_PROPERTY_ID?.trim() ?? "";
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN?.trim() ?? "";

  if (
    !PROPERTY_ID.test(propertyId) ||
    !clientId ||
    !clientSecret ||
    !refreshToken
  ) {
    return null;
  }

  return { propertyId, clientId, clientSecret, refreshToken };
}
