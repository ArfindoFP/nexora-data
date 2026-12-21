import { afterEach, describe, expect, it, vi } from "vitest";

import { getGa4Config, getGaMeasurementId } from "./env";

const GA4_ENV_KEYS = [
  "GA4_PROPERTY_ID",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_REFRESH_TOKEN",
] as const;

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
  it("mengembalikan kredensial OAuth lengkap", () => {
    stubGa4Env({
      GA4_PROPERTY_ID: " 123456789 ",
      GOOGLE_CLIENT_ID: "client.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "secret",
      GOOGLE_REFRESH_TOKEN: "refresh",
    });
    expect(getGa4Config()).toEqual({
      propertyId: "123456789",
      clientId: "client.apps.googleusercontent.com",
      clientSecret: "secret",
      refreshToken: "refresh",
    });
  });

  it("mengembalikan null bila ada env kosong", () => {
    stubGa4Env({
      GA4_PROPERTY_ID: "123456789",
      GOOGLE_CLIENT_ID: "client",
      GOOGLE_CLIENT_SECRET: "",
      GOOGLE_REFRESH_TOKEN: "refresh",
    });
    expect(getGa4Config()).toBeNull();
  });

  it("mengembalikan null bila property ID bukan angka", () => {
    stubGa4Env({
      GA4_PROPERTY_ID: "abc123",
      GOOGLE_CLIENT_ID: "client",
      GOOGLE_CLIENT_SECRET: "secret",
      GOOGLE_REFRESH_TOKEN: "refresh",
    });
    expect(getGa4Config()).toBeNull();
  });
});
