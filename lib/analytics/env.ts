const MEASUREMENT_ID = /^G-[A-Z0-9]{4,}$/;
const PROPERTY_ID = /^\d+$/;

/** Measurement ID publik dari GA4; null bila kosong atau formatnya salah. */
export function getGaMeasurementId(): string | null {
  const value = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "";
  return MEASUREMENT_ID.test(value) ? value : null;
}

export type Ga4Config = {
  propertyId: string;
  clientEmail: string;
  privateKey: string;
};

/**
 * Kredensial server GA4 Data API dari service account: isi JSON key utuh
 * disimpan di env `GA4_SERVICE_ACCOUNT_KEY`. Null bila env kosong/tidak valid
 * atau property ID bukan angka. Tidak pernah melempar.
 */
export function getGa4Config(): Ga4Config | null {
  const propertyId = process.env.GA4_PROPERTY_ID?.trim() ?? "";
  const raw = process.env.GA4_SERVICE_ACCOUNT_KEY?.trim() ?? "";
  if (!PROPERTY_ID.test(propertyId) || !raw) return null;

  try {
    const key = JSON.parse(raw) as {
      client_email?: unknown;
      private_key?: unknown;
    };
    if (typeof key.client_email !== "string") return null;
    if (typeof key.private_key !== "string") return null;

    const clientEmail = key.client_email.trim();
    if (!clientEmail || !key.private_key.includes("PRIVATE KEY")) return null;

    return { propertyId, clientEmail, privateKey: key.private_key };
  } catch {
    return null;
  }
}
