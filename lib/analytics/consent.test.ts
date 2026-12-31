import { describe, expect, it } from "vitest";

import { formatConsentValue, parseConsentValue } from "./consent";

describe("parseConsentValue", () => {
  it("menerima format berversi saat ini", () => {
    expect(parseConsentValue("granted:v1")).toBe("granted");
    expect(parseConsentValue("denied:v1")).toBe("denied");
  });

  it("menerima format lama sebagai versi 1", () => {
    expect(parseConsentValue("granted")).toBe("granted");
    expect(parseConsentValue("denied")).toBe("denied");
  });

  it("menolak nilai kosong, rusak, atau versi lain", () => {
    expect(parseConsentValue(null)).toBeNull();
    expect(parseConsentValue("")).toBeNull();
    expect(parseConsentValue("mungkin:v1")).toBeNull();
    expect(parseConsentValue("granted:v2")).toBeNull();
    expect(parseConsentValue("granted:v1", 2)).toBeNull();
    expect(parseConsentValue("granted", 2)).toBeNull();
  });

  it("round-trip dengan formatConsentValue", () => {
    expect(parseConsentValue(formatConsentValue("granted"))).toBe("granted");
    expect(parseConsentValue(formatConsentValue("denied", 2), 2)).toBe("denied");
  });
});
