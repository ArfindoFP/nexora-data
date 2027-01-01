import { describe, expect, it } from "vitest";

import { alertLabel, alertDescription, detectSuspicious } from "./security-monitor";

describe("security-monitor", () => {
  describe("alertLabel", () => {
    it("return label Indonesia per jenis", () => {
      expect(alertLabel("brute_force_login")).toBe("Brute force login admin");
      expect(alertLabel("booking_spam")).toBe("Spam form booking");
    });
  });

  describe("alertDescription", () => {
    it("return deskripsi singkat per jenis", () => {
      expect(alertDescription("brute_force_login")).toContain("menebak password");
      expect(alertDescription("status_probe")).toContain("mencari nomor tiket");
      expect(alertDescription("booking_spam")).toContain("mengirim form booking");
    });
  });

  it("deteksi brute force login admin (≥8)", () => {
    const rows = [
      { key: "admin-login:1.2.3.4", count: 9, reset_at: new Date() },
      { key: "booking:ip:1.2.3.5", count: 3, reset_at: new Date() },
    ];
    const alerts = detectSuspicious(rows);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      type: "brute_force_login",
      key: "admin-login:1.2.3.4",
      count: 9,
      ip: "1.2.3.4",
      severity: "high",
    });
  });

  it("deteksi login fail spike (≥5)", () => {
    const rows = [
      { key: "admin-login-fail:10.0.0.1", count: 5, reset_at: new Date() },
    ];
    const alerts = detectSuspicious(rows);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.type).toBe("failed_login_spike");
  });

  it("deteksi spam booking (≥5)", () => {
    const rows = [
      { key: "booking:ip:2.3.4.5", count: 6, reset_at: new Date() },
    ];
    const alerts = detectSuspicious(rows);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      type: "booking_spam",
      ip: "2.3.4.5",
    });
  });

  it("deteksi prober status (≥15)", () => {
    const rows = [
      { key: "status:ip:3.4.5.6", count: 15, reset_at: new Date() },
    ];
    const alerts = detectSuspicious(rows);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.type).toBe("status_probe");
  });

  it("skip rate limit rendah atau expired", () => {
    const rows = [
      { key: "admin-login:7.7.7.7", count: 3, reset_at: new Date() },
      { key: "booking:ip:1.1.1.1", count: 2, reset_at: new Date() },
    ];
    const alerts = detectSuspicious(rows);
    expect(alerts).toHaveLength(0);
  });

  it("banyak alert berbeda IP/key", () => {
    const rows = [
      { key: "admin-login:1.1.1.1", count: 8, reset_at: new Date() },
      { key: "testimonial:ip:2.2.2.2", count: 5, reset_at: new Date() },
      { key: "warranty:ip:3.3.3.3", count: 15, reset_at: new Date() },
    ];
    const alerts = detectSuspicious(rows);
    expect(alerts).toHaveLength(3);
    expect(alerts.map((a) => a.type)).toEqual([
      "brute_force_login",
      "testimonial_spam",
      "warranty_probe",
    ]);
  });

  it("alertLabel return readable label", () => {
    expect(alertLabel("brute_force_login")).toBe("Brute force login admin");
    expect(alertLabel("status_probe")).toBe("Prober cek status");
  });
});
