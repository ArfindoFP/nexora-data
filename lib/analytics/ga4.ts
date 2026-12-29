import { createHash, createSign } from "node:crypto";

import type { Ga4Config } from "./env";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REPORT_URL = "https://analyticsdata.googleapis.com/v1beta/properties";
const SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
const TIMEOUT_MS = 10_000;
const EXPIRY_SKEW_MS = 60_000;
const ASSERTION_TTL_SECONDS = 3600;

/** Error GA4 dengan pesan aman untuk ditampilkan ke pengguna. */
export class Ga4Error extends Error {
  constructor(message: string) {
    super(message);
    this.name = "Ga4Error";
  }
}

export type GaReportRequest = {
  dateRanges: Array<{ startDate: string; endDate: string }>;
  dimensions?: Array<{ name: string }>;
  metrics: Array<{ name: string }>;
  dimensionFilter?: {
    filter: {
      fieldName: string;
      inListFilter: { values: string[] };
    };
  };
  limit?: number;
  orderBys?: Array<{
    dimension?: { dimensionName: string };
    metric?: { metricName: string };
    desc?: boolean;
  }>;
};

export type GaReportResponse = {
  rows?: Array<{
    dimensionValues?: Array<{ value: string }>;
    metricValues?: Array<{ value: string }>;
  }>;
};

type GaAuth = Pick<Ga4Config, "clientEmail" | "privateKey">;

type CachedToken = { token: string; expiresAt: number };

const tokenCache = new Map<string, CachedToken>();

function authCacheKey(auth: GaAuth): string {
  return createHash("sha256")
    .update(`${auth.clientEmail}\n${auth.privateKey}`)
    .digest("hex");
}

/** JWT service account (RS256) untuk ditukar jadi access token GA4. */
function signAssertion(auth: GaAuth, nowMs: number): string {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const issuedAt = Math.floor(nowMs / 1000);
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: auth.clientEmail,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: issuedAt,
    exp: issuedAt + ASSERTION_TTL_SECONDS,
  })}`;
  const signature = createSign("RSA-SHA256")
    .update(unsigned)
    .sign(auth.privateKey, "base64url");
  return `${unsigned}.${signature}`;
}

async function errorDetail(response: Response): Promise<string> {
  try {
    return (await response.text()).replace(/\s+/g, " ").slice(0, 300);
  } catch {
    return "";
  }
}

function logFailure(context: string, status: number, detail: string): void {
  console.error(`GA4 ${context} (HTTP ${status}): ${detail}`);
}

/**
 * Tukar JWT service account menjadi access token GA4, lalu cache di memori
 * sampai mendekati kedaluwarsa. Kunci cache ikut berubah bila kunci diganti.
 */
export async function getAccessToken(
  auth: GaAuth,
  nowMs: number = Date.now(),
): Promise<string> {
  const key = authCacheKey(auth);
  const cached = tokenCache.get(key);
  if (cached && cached.expiresAt > nowMs) return cached.token;

  let assertion: string;
  try {
    assertion = signAssertion(auth, nowMs);
  } catch {
    throw new Ga4Error(
      "Kunci service account Google Analytics tidak valid. Periksa GA4_SERVICE_ACCOUNT_KEY.",
    );
  }

  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });

  let response: Response;
  try {
    response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Ga4Error("Tidak bisa menghubungi Google Analytics. Coba lagi nanti.");
  }

  if (!response.ok) {
    const detail = await errorDetail(response);
    logFailure("token", response.status, detail);
    if (response.status === 429) {
      throw new Ga4Error(
        "Kuota Google Analytics sedang penuh. Coba lagi beberapa menit lagi.",
      );
    }
    if ([400, 401, 403].includes(response.status)) {
      throw new Ga4Error(
        "Kredensial service account Google Analytics ditolak. Periksa GA4_SERVICE_ACCOUNT_KEY.",
      );
    }
    throw new Ga4Error(
      `Google Analytics gagal memproses permintaan (HTTP ${response.status}).`,
    );
  }

  let payload: { access_token?: string; expires_in?: number };
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    throw new Ga4Error("Google Analytics gagal memproses permintaan (HTTP 200).");
  }

  if (!payload.access_token) {
    throw new Ga4Error(
      "Kredensial service account Google Analytics ditolak. Periksa GA4_SERVICE_ACCOUNT_KEY.",
    );
  }

  const expiresInSeconds =
    typeof payload.expires_in === "number" && Number.isFinite(payload.expires_in)
      ? payload.expires_in
      : 3600;
  tokenCache.set(key, {
    token: payload.access_token,
    expiresAt: nowMs + Math.max(0, expiresInSeconds * 1000 - EXPIRY_SKEW_MS),
  });

  return payload.access_token;
}

/** Jalankan satu laporan GA4 Data API dengan access token service account. */
export async function runReport(
  config: Ga4Config,
  body: GaReportRequest,
): Promise<GaReportResponse> {
  const token = await getAccessToken(config);

  let response: Response;
  try {
    response = await fetch(`${REPORT_URL}/${config.propertyId}:runReport`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Ga4Error("Tidak bisa menghubungi Google Analytics. Coba lagi nanti.");
  }

  if (!response.ok) {
    const detail = await errorDetail(response);
    logFailure("report", response.status, detail);
    if (response.status === 401 || response.status === 403) {
      throw new Ga4Error(
        "Service account belum diberi akses Viewer ke properti Google Analytics, atau Google Analytics Data API belum diaktifkan.",
      );
    }
    if (response.status === 429) {
      throw new Ga4Error(
        "Kuota Google Analytics sedang penuh. Coba lagi beberapa menit lagi.",
      );
    }
    throw new Ga4Error(
      `Google Analytics gagal memproses permintaan (HTTP ${response.status}).`,
    );
  }

  try {
    return (await response.json()) as GaReportResponse;
  } catch {
    throw new Ga4Error("Google Analytics gagal memproses permintaan (HTTP 200).");
  }
}
