import { describe, expect, it } from "vitest";
import { toPublicTracking } from "./tracking";

describe("toPublicTracking", () => {
  it("hanya mengeluarkan field aman", () => {
    const result = toPublicTracking({
      ticket_number: "NXD-2611-001-K9M4",
      device_type: "laptop",
      status: "dikerjakan",
      estimated_finish_at: null,
      timeline: [],
    });
    expect(result).not.toHaveProperty("customer_id");
    expect(result).not.toHaveProperty("customer_phone");
    expect(result).toHaveProperty("timeline");
    expect(Array.isArray(result.timeline)).toBe(true);
  });

  it("membuang catatan internal yang kosong", () => {
    const result = toPublicTracking({
      ticket_number: "NXD-2611-001-K9M4",
      device_type: "laptop",
      status: "dikerjakan",
      estimated_finish_at: null,
      timeline: [
        { to_status: "diagnosa", public_note: null, created_at: "2026-12-06T10:00:00.000Z" },
        { to_status: "dikerjakan", public_note: "Ganti RAM", created_at: "2026-12-07T09:00:00.000Z" },
      ],
    });
    expect(result.timeline[0]?.note).toBeNull();
    expect(result.timeline[1]?.note).toBe("Ganti RAM");
  });

  it("mengabaikan created_at tidak valid", () => {
    const result = toPublicTracking({
      ticket_number: "NXD-2611-001-K9M4",
      device_type: "laptop",
      status: "dikerjakan",
      estimated_finish_at: null,
      timeline: [
        { to_status: "diagnosa", public_note: "Ok", created_at: "invalid-date" },
        { to_status: "dikerjakan", public_note: "Ok", created_at: "2026-12-07T09:00:00.000Z" },
      ],
    });
    expect(result.timeline.length).toBe(1);
  });
});