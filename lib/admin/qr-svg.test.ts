import { describe, expect, it } from "vitest";

import { buildQrSvg } from "./qr-svg";

describe("buildQrSvg", () => {
  it("menggambar QR 25 modul per blok tanpa stroke", () => {
    const svg = buildQrSvg("HTTPS://NEXORA-DATA.COM/S/NXD-2612-031-4TS9");
    expect(svg).toContain('viewBox="0 0 25 25"');
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toContain('<path fill="#000000"');
    expect(svg).not.toContain("stroke");
  });
});
