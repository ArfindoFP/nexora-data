import { afterEach, describe, expect, it, vi } from "vitest";

import {
  eventNameFromHref,
  isTrackedPath,
  trackEvent,
} from "./tracking";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isTrackedPath", () => {
  it("melacak halaman publik", () => {
    expect(isTrackedPath("/")).toBe(true);
    expect(isTrackedPath("/layanan")).toBe(true);
    expect(isTrackedPath("/administrator")).toBe(true);
  });

  it("tidak melacak area admin dan gerbang sambutan", () => {
    expect(isTrackedPath("/admin")).toBe(false);
    expect(isTrackedPath("/admin/analitik")).toBe(false);
    expect(isTrackedPath("/selamat-datang")).toBe(false);
  });
});

describe("eventNameFromHref", () => {
  it("mengenali tautan WhatsApp, telepon, dan email", () => {
    expect(eventNameFromHref("https://wa.me/628123456789?text=halo")).toBe(
      "klik_whatsapp",
    );
    expect(eventNameFromHref("https://api.whatsapp.com/send?phone=62812")).toBe(
      "klik_whatsapp",
    );
    expect(eventNameFromHref("tel:+628123456789")).toBe("klik_telepon");
    expect(eventNameFromHref("mailto:Nexora.dat4@gmail.com")).toBe("klik_email");
  });

  it("mengabaikan tautan lain dan host mirip", () => {
    expect(eventNameFromHref("https://contoh.com")).toBeNull();
    expect(eventNameFromHref("https://wa.me.evil.com/xxx")).toBeNull();
    expect(eventNameFromHref("")).toBeNull();
  });
});

describe("trackEvent", () => {
  it("tidak melempar saat gtag belum tersedia", () => {
    expect(() => trackEvent("klik_whatsapp")).not.toThrow();
    vi.stubGlobal("window", {});
    expect(() => trackEvent("klik_telepon")).not.toThrow();
  });

  it("mengirim event ke gtag saat tersedia", () => {
    const gtag = vi.fn();
    vi.stubGlobal("window", { gtag });
    trackEvent("klik_whatsapp", { link_url: "https://wa.me/62812" });
    expect(gtag).toHaveBeenCalledWith("event", "klik_whatsapp", {
      link_url: "https://wa.me/62812",
    });
  });
});
