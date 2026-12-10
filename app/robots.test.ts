import { describe, expect, it } from "vitest";
import robots from "./robots";

const result = robots();
const rule = Array.isArray(result.rules) ? result.rules[0] : result.rules;

describe("robots.txt", () => {
  it("menutup area privat", () => {
    expect(rule.disallow).toEqual(["/admin", "/api", "/auth"]);
  });

  it("menunjuk sitemap versi www", () => {
    expect(result.sitemap).toBe("https://www.nexora-data.com/sitemap.xml");
  });
});
