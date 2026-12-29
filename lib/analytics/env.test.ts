import { afterEach, describe, expect, it, vi } from "vitest";

import { getGa4Config, getGaMeasurementId } from "./env";

const GA4_ENV_KEYS = ["GA4_PROPERTY_ID", "GA4_SERVICE_ACCOUNT_KEY"] as const;

const VALID_KEY = JSON.stringify({
  client_email: "nexora-ga4-reader@proyek.iam.gserviceaccount.com",
  private_key: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n",
});

function stubGa4Env(
  values: Partial<Record<(typeof GA4_ENV_KEYS)[number], string>>,
) {
  for (const key of GA4_ENV_KEYS) vi.stubEnv(key, values[key] ?? "");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getGaMeasurementId", () => {
  it("mengembalikan ID valid yang sudah di-trim", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", "  G-ABC123  ");
    expect(getGaMeasurementId()).toBe("G-ABC123");
  });

  it.each(["", "UA-123", "abc", "G-12"])(
    "mengembalikan null untuk nilai tidak valid %j",
    (value) => {
      vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", value);
      expect(getGaMeasurementId()).toBeNull();
    },
  );
});

describe("getGa4Config", () => {
  it("mengembalikan kredensial service account lengkap", () => {
    stubGa4Env({
      GA4_PROPERTY_ID: " 123456789 ",
      GA4_SERVICE_ACCOUNT_KEY: VALID_KEY,
    });
    expect(getGa4Config()).toEqual({
      propertyId: "123456789",
      clientEmail: "nexora-ga4-reader@proyek.iam.gserviceaccount.com",
      privateKey: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n",
    });
  });

  it("mengembalikan null bila ada env kosong", () => {
    stubGa4Env({ GA4_PROPERTY_ID: "123456789", GA4_SERVICE_ACCOUNT_KEY: "" });
    expect(getGa4Config()).toBeNull();
  });

  it("mengembalikan null bila property ID bukan angka", () => {
    stubGa4Env({
      GA4_PROPERTY_ID: "abc123",
      GA4_SERVICE_ACCOUNT_KEY: VALID_KEY,
    });
    expect(getGa4Config()).toBeNull();
  });

  it.each([
    ["JSON rusak", "{bukan json"],
    ["tanpa client_email", JSON.stringify({ private_key: "-----BEGIN PRIVATE KEY-----" })],
    ["tanpa private_key", JSON.stringify({ client_email: "a@b.c" })],
    ["private_key bukan PEM", JSON.stringify({ client_email: "a@b.c", private_key: "abc" })],
  ])("mengembalikan null untuk kunci %s", (_label, raw) => {
    stubGa4Env({ GA4_PROPERTY_ID: "123456789", GA4_SERVICE_ACCOUNT_KEY: raw });
    expect(getGa4Config()).toBeNull();
  });
});
