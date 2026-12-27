import { describe, expect, it } from "vitest";
import sitemap from "./sitemap";

const urls = sitemap().map((entry) => entry.url);

describe("sitemap publik", () => {
  it("memakai host www untuk semua entri", () => {
    for (const url of urls) {
      expect(url.startsWith("https://www.nexora-data.com")).toBe(true);
    }
  });

  it("mendaftarkan halaman konten termasuk tarif", () => {
    expect(urls).toContain("https://www.nexora-data.com/tarif");
  });

  it("mendaftarkan ketentuan dan kebijakan privasi", () => {
    expect(urls).toContain("https://www.nexora-data.com/ketentuan");
    expect(urls).toContain("https://www.nexora-data.com/privasi");
  });

  it("tidak mendaftarkan halaman form/utility", () => {
    expect(urls).not.toContain("https://www.nexora-data.com/cek-status");
  });
});
