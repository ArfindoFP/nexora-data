import { generateKeyPairSync } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import { Ga4Error, getAccessToken, runReport } from "./ga4";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const PRIVATE_KEY_PEM = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function uniqueAuth(suffix: string) {
  return {
    clientEmail: `sa-${suffix}@proyek.iam.gserviceaccount.com`,
    privateKey: PRIVATE_KEY_PEM,
  };
}

function decodeAssertion(value: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(value.split(".")[1], "base64url").toString());
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("getAccessToken", () => {
  it("menukar JWT service account lewat endpoint OAuth dan meng-cache hasilnya", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({ access_token: "token-cache-1", expires_in: 3600 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const auth = uniqueAuth("cache");

    expect(await getAccessToken(auth)).toBe("token-cache-1");
    expect(await getAccessToken(auth)).toBe("token-cache-1");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://oauth2.googleapis.com/token");
    expect(init.method).toBe("POST");
    expect(init.cache).toBe("no-store");
    const body = init.body as URLSearchParams;
    expect(body.get("grant_type")).toBe(
      "urn:ietf:params:oauth:grant-type:jwt-bearer",
    );

    const claims = decodeAssertion(String(body.get("assertion")));
    expect(claims).toMatchObject({
      iss: auth.clientEmail,
      scope: "https://www.googleapis.com/auth/analytics.readonly",
      aud: "https://oauth2.googleapis.com/token",
    });
  });

  it("memetakan penolakan OAuth menjadi pesan aman berbahasa Indonesia", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({ error: "invalid_grant" }, 400),
        ),
    );

    const error = await getAccessToken(uniqueAuth("reject")).catch((e) => e);
    expect(error).toBeInstanceOf(Ga4Error);
    expect(error.message).toMatch(/Kredensial service account/);
  });

  it("memetakan kunci rusak ke pesan kunci tidak valid", async () => {
    const error = await getAccessToken({
      clientEmail: "sa-rusak@proyek.iam.gserviceaccount.com",
      privateKey: "bukan-kunci",
    }).catch((e) => e);
    expect(error).toBeInstanceOf(Ga4Error);
    expect(error.message).toMatch(/Kunci service account/);
  });

  it("memetakan gangguan jaringan ke pesan koneksi", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValueOnce(new TypeError("fetch failed")),
    );

    const error = await getAccessToken(uniqueAuth("network")).catch((e) => e);
    expect(error).toBeInstanceOf(Ga4Error);
    expect(error.message).toMatch(/Tidak bisa menghubungi Google Analytics/);
  });
});

describe("runReport", () => {
  it("memanggil endpoint runReport dengan bearer token dan body laporan", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ access_token: "token-report-1", expires_in: 3600 }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ rows: [{ metricValues: [{ value: "12" }] }] }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const config = { propertyId: "123456789", ...uniqueAuth("report-ok") };
    const reportBody = {
      dateRanges: [{ startDate: "2026-12-01", endDate: "2026-12-07" }],
      metrics: [{ name: "totalUsers" }],
    };
    const result = await runReport(config, reportBody);

    expect(result).toEqual({ rows: [{ metricValues: [{ value: "12" }] }] });
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe(
      "https://analyticsdata.googleapis.com/v1beta/properties/123456789:runReport",
    );
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Authorization")).toBe(
      "Bearer token-report-1",
    );
    expect(JSON.parse(String(init.body))).toEqual(reportBody);
    expect(init.cache).toBe("no-store");
  });

  it("memetakan 403 laporan ke pesan akses Viewer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({ access_token: "token-report-403", expires_in: 3600 }),
        )
        .mockResolvedValueOnce(jsonResponse({ error: { message: "denied" } }, 403)),
    );

    const config = { propertyId: "123456789", ...uniqueAuth("report-403") };
    const error = await runReport(config, {
      dateRanges: [{ startDate: "2026-12-01", endDate: "2026-12-07" }],
      metrics: [{ name: "totalUsers" }],
    }).catch((e) => e);
    expect(error).toBeInstanceOf(Ga4Error);
    expect(error.message).toMatch(/akses Viewer|Data API/);
  });
});
