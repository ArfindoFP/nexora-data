import { describe, expect, it, vi, beforeEach } from "vitest";

// Mock dependencies before importing route handlers
vi.mock("@/lib/supabase/rate-limit", () => ({
  rateLimit: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));

import { POST as serviceStatusHandler } from "@/app/api/public/service-status/route";
import { POST as warrantyHandler } from "@/app/api/public/warranty/route";
import { GET as testimonialsHandler, POST as submitTestimonialHandler } from "@/app/api/public/testimonials/route";
import { POST as bookingHandler } from "@/app/api/public/bookings/route";
import { rateLimit } from "@/lib/supabase/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

describe("Pengujian Keamanan: Anti Brute-Force & Kebocoran Data", () => {
  const mockedRateLimit = vi.mocked(rateLimit);
  const mockedAdminClient = vi.mocked(createSupabaseAdminClient);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("1. Perlindungan Brute-Force pada Tracking Servis (/api/public/service-status)", () => {
    it("menolak request dengan 429 dan Retry-After jika rate limit IP terlampaui", async () => {
      mockedRateLimit.mockResolvedValueOnce({
        ok: false,
        retryAfterSeconds: 45,
      });

      const request = new Request("http://localhost/api/public/service-status", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "203.0.113.195",
        },
        body: JSON.stringify({ ticket_number: "NXD-2611-001-K9M4" }),
      });

      const res = await serviceStatusHandler(request);
      expect(res.status).toBe(429);
      expect(res.headers.get("Retry-After")).toBe("45");

      const body = await res.json();
      expect(body.error.message).toContain("Terlalu banyak permintaan");
    });

    it("menolak request dengan 429 jika nomor tiket ditebak berkali-kali (brute-force tiket)", async () => {
      // IP lolos, tetapi ticket rate limit terlampaui
      mockedRateLimit
        .mockResolvedValueOnce({ ok: true, retryAfterSeconds: 0 })
        .mockResolvedValueOnce({ ok: false, retryAfterSeconds: 60 });

      const request = new Request("http://localhost/api/public/service-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticket_number: "NXD-2611-001-K9M4",
          phone: "08123456789",
        }),
      });

      const res = await serviceStatusHandler(request);
      expect(res.status).toBe(429);
      expect(res.headers.get("Retry-After")).toBe("60");
    });

    it("menolak format tiket ngawur sebelum menyentuh database", async () => {
      mockedRateLimit.mockResolvedValue({ ok: true, retryAfterSeconds: 0 });

      const request = new Request("http://localhost/api/public/service-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticket_number: "' OR '1'='1",
          phone: "08123456789",
        }),
      });

      const res = await serviceStatusHandler(request);
      expect(res.status).toBe(422);
      expect(mockedAdminClient).not.toHaveBeenCalled();
    });
  });

  describe("2. Uji Kebocoran Data pada Tracking Servis (/api/public/service-status)", () => {
    it("TIDAK membocorkan nama pelanggan, no HP, keluhan, biaya, atau id internal", async () => {
      mockedRateLimit.mockResolvedValue({ ok: true, retryAfterSeconds: 0 });

      const orderQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: {
            id: "order-uuid-rahasia",
            ticket_number: "NXD-2611-001-K9M4",
            status: "dikerjakan",
            estimated_finish_at: "2026-11-20T10:00:00+07:00",
            device_id: "device-uuid-rahasia",
            customer_id: "customer-uuid-rahasia",
            complaint: "Layar retak parah setelah jatuh dari motor",
            diagnosis: "IC Touchscreen pecah",
            total_amount: 850000,
            customer_name: "Budi Rahasia",
            phone: "08123456789",
          },
          error: null,
        }),
      };

      const customerQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: { phone: "08123456789", name: "Budi Rahasia" },
          error: null,
        }),
      };

      const deviceQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: {
            device_type: "laptop",
            serial_number: "SN-RAHASIA-12345",
          },
          error: null,
        }),
      };

      const historyQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({
          data: [
            {
              to_status: "dikerjakan",
              public_note: "Ganti RAM",
              note: "catatan internal rahasia",
              created_at: "2026-11-20T09:00:00.000Z",
            },
          ],
          error: null,
        }),
      };

      mockedAdminClient.mockReturnValue({
        from: vi.fn((table: string) => {
          if (table === "service_orders") return orderQuery;
          if (table === "customers") return customerQuery;
          if (table === "devices") return deviceQuery;
          if (table === "service_status_history") return historyQuery;
          return orderQuery;
        }),
      } as unknown as ReturnType<typeof createSupabaseAdminClient>);

      const request = new Request("http://localhost/api/public/service-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticket_number: "NXD-2611-001-K9M4",
          phone: "08123456789",
        }),
      });

      const res = await serviceStatusHandler(request);
      expect(res.status).toBe(200);

      const payload = await res.json();
      expect(payload.data).toBeDefined();

      const forbiddenKeys = [
        "id",
        "customer_id",
        "customer_name",
        "phone",
        "complaint",
        "diagnosis",
        "total_amount",
        "serial_number",
        "device_id",
        "note",
      ];

      for (const key of forbiddenKeys) {
        expect(payload.data).not.toHaveProperty(key);
      }

      // Hanya field publik + timeline yang diizinkan
      expect(Object.keys(payload.data).sort()).toEqual([
        "device_type",
        "estimated_finish_at",
        "status",
        "ticket_number",
        "timeline",
      ]);
      expect(payload.data.timeline).toEqual([
        {
          status: "dikerjakan",
          note: "Ganti RAM",
          created_at: "2026-11-20T09:00:00.000Z",
        },
      ]);
    });

    it("menolak nomor WhatsApp yang tidak cocok dengan respons yang sama seperti tiket tidak ada", async () => {
      mockedRateLimit.mockResolvedValue({ ok: true, retryAfterSeconds: 0 });

      const orderQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: {
            id: "order-uuid-rahasia",
            ticket_number: "NXD-2611-001-K9M4",
            status: "dikerjakan",
            estimated_finish_at: null,
            device_id: "device-uuid-rahasia",
            customer_id: "customer-uuid-rahasia",
          },
          error: null,
        }),
      };

      const customerQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: { phone: "08123456789" },
          error: null,
        }),
      };

      mockedAdminClient.mockReturnValue({
        from: vi.fn((table: string) =>
          table === "service_orders" ? orderQuery : customerQuery,
        ),
      } as unknown as ReturnType<typeof createSupabaseAdminClient>);

      const request = new Request("http://localhost/api/public/service-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticket_number: "NXD-2611-001-K9M4",
          phone: "08199999999",
        }),
      });

      const res = await serviceStatusHandler(request);
      expect(res.status).toBe(404);

      const payload = await res.json();
      expect(payload.error.message).toContain("tidak ditemukan");
    });
  });

  describe("3. Perlindungan Brute-Force & Kebocoran pada Cek Garansi (/api/public/warranty)", () => {
    it("menolak request brute-force pada endpoint garansi", async () => {
      mockedRateLimit.mockResolvedValueOnce({
        ok: false,
        retryAfterSeconds: 30,
      });

      const request = new Request("http://localhost/api/public/warranty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket_number: "NXD-2611-001-K9M4" }),
      });

      const res = await warrantyHandler(request);
      expect(res.status).toBe(429);
      expect(res.headers.get("Retry-After")).toBe("30");
    });

    it("TIDAK membocorkan identitas pribadi pelanggan saat cek garansi", async () => {
      mockedRateLimit.mockResolvedValue({ ok: true, retryAfterSeconds: 0 });

      const mockOrderQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: {
            id: "order-uuid-rahasia",
            ticket_number: "NXD-2611-001-K9M4",
            device_id: "device-uuid-rahasia",
            customer_id: "customer-uuid-rahasia",
            customer_name: "Santoso Rahasia",
            phone: "08999999999",
          },
          error: null,
        }),
      };

      const mockCustomerQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: { phone: "08123456789" },
          error: null,
        }),
      };

      const mockDeviceQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: { device_type: "hp" },
          error: null,
        }),
      };

      const mockWarrantyQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: {
            duration_days: 14,
            starts_at: "2026-11-10T00:00:00Z",
            expires_at: "2026-11-24T00:00:00Z",
            terms: "Hanya untuk part yang diganti.",
            cost_price: 150000,
          },
          error: null,
        }),
      };

      mockedAdminClient.mockReturnValue({
        from: vi.fn((table: string) => {
          if (table === "service_orders") return mockOrderQuery;
          if (table === "customers") return mockCustomerQuery;
          if (table === "devices") return mockDeviceQuery;
          if (table === "service_warranties") return mockWarrantyQuery;
          return mockOrderQuery;
        }),
      } as unknown as ReturnType<typeof createSupabaseAdminClient>);

      const request = new Request("http://localhost/api/public/warranty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticket_number: "NXD-2611-001-K9M4",
          phone: "08123456789",
        }),
      });

      const res = await warrantyHandler(request);
      expect(res.status).toBe(200);

      const payload = await res.json();
      expect(payload.data).toBeDefined();

      const forbiddenKeys = [
        "customer_name",
        "phone",
        "customer_id",
        "cost_price",
        "device_id",
        "id",
      ];

      for (const key of forbiddenKeys) {
        expect(payload.data).not.toHaveProperty(key);
      }

      expect(payload.data.ticket_number).toBe("NXD-2611-001-K9M4");
      expect(payload.data.active).toBeDefined();
    });

    it("menolak cek garansi tanpa nomor HP sebelum menyentuh database", async () => {
      mockedRateLimit.mockResolvedValue({ ok: true, retryAfterSeconds: 0 });

      const request = new Request("http://localhost/api/public/warranty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket_number: "NXD-2611-001-K9M4" }),
      });

      const res = await warrantyHandler(request);
      expect(res.status).toBe(422);
      expect(mockedAdminClient).not.toHaveBeenCalled();
    });

    it("mengembalikan 404 yang sama saat nomor HP tidak cocok", async () => {
      mockedRateLimit.mockResolvedValue({ ok: true, retryAfterSeconds: 0 });

      const mockOrderQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: {
            id: "order-uuid-rahasia",
            ticket_number: "NXD-2611-001-K9M4",
            device_id: "device-uuid-rahasia",
            customer_id: "customer-uuid-rahasia",
          },
          error: null,
        }),
      };

      const mockCustomerQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: { phone: "08199999999" },
          error: null,
        }),
      };

      const mockWarrantyQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      };

      mockedAdminClient.mockReturnValue({
        from: vi.fn((table: string) => {
          if (table === "service_orders") return mockOrderQuery;
          if (table === "customers") return mockCustomerQuery;
          if (table === "service_warranties") return mockWarrantyQuery;
          return mockOrderQuery;
        }),
      } as unknown as ReturnType<typeof createSupabaseAdminClient>);

      const request = new Request("http://localhost/api/public/warranty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticket_number: "NXD-2611-001-K9M4",
          phone: "08123456789",
        }),
      });

      const res = await warrantyHandler(request);
      expect(res.status).toBe(404);

      const payload = await res.json();
      expect(payload.error.message).toBe(
        "Data garansi tidak ditemukan. Periksa nomor tiket dan nomor WhatsApp.",
      );
      expect(mockWarrantyQuery.maybeSingle).not.toHaveBeenCalled();
    });
  });

  describe("4. Masking & Privasi pada Testimoni Publik (/api/public/testimonials)", () => {
    it("menyamarkan nama belakang pelanggan dan tidak menyertakan nomor HP/ID", async () => {
      const mockQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({
          data: [
            {
              customer_name: "Budi Santoso",
              rating: 5,
              message: "Servis laptop cepat dan memuaskan",
              created_at: "2026-11-14T10:00:00Z",
              phone: "081234567890",
              id: "testi-uuid-rahasia",
              source: "google_maps",
              source_url: "https://maps.google.com/ulasan-budi",
              avatar_url: "https://example.com/avatar.webp",
              featured: true,
            },
            {
              customer_name: "Siti Rahmawati Putri",
              rating: 5,
              message: "Ganti baterai HP bergaransi",
              created_at: "2026-11-14T11:00:00Z",
              source: "situs",
              source_url: null,
              avatar_url: null,
              featured: false,
            },
          ],
          error: null,
        }),
      };

      mockedAdminClient.mockReturnValue({
        from: vi.fn().mockReturnValue(mockQuery),
      } as unknown as ReturnType<typeof createSupabaseAdminClient>);

      const res = await testimonialsHandler();
      expect(res.status).toBe(200);

      const payload = await res.json();
      expect(payload.data.all).toHaveLength(2);

      // Sorotan hanya baris yang ditandai, dan tetap membawa sumber Google.
      expect(payload.data.featured).toHaveLength(1);
      expect(payload.data.featured[0].name).toBe("Budi S.");
      expect(payload.data.featured[0].source).toBe("google_maps");
      expect(payload.data.featured[0].source_url).toBe("https://maps.google.com/ulasan-budi");
      expect(payload.data.featured[0].avatar_url).toBe("https://example.com/avatar.webp");

      // Pastikan nama tersamar: "Budi Santoso" -> "Budi S.", "Siti Rahmawati Putri" -> "Siti R. P."
      expect(payload.data.all[0].name).toBe("Budi S.");
      expect(payload.data.all[1].name).toBe("Siti R. P.");

      // Pastikan nomor HP, ID, atau tanda sorotan tidak pernah bocor
      for (const item of payload.data.all) {
        expect(item).not.toHaveProperty("phone");
        expect(item).not.toHaveProperty("id");
        expect(item).not.toHaveProperty("featured");
      }
    });
  });

  describe("5. Respons Minimal Booking Publik (/api/public/bookings)", () => {
    it("hanya mengembalikan kode referensi, tanpa memantulkan balik data pribadi", async () => {
      mockedRateLimit.mockResolvedValue({ ok: true, retryAfterSeconds: 0 });

      const mockQuery = {
        insert: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: { reference: "BKG-2611-001" },
          error: null,
        }),
      };

      mockedAdminClient.mockReturnValue({
        from: vi.fn().mockReturnValue(mockQuery),
      } as unknown as ReturnType<typeof createSupabaseAdminClient>);

      const request = new Request("http://localhost/api/public/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: "Budi Santoso",
          phone: "081234567890",
          device_type: "laptop",
          brand: "Asus",
          model: "Zenbook",
          complaint: "Layar blank hitam setelah booting",
          method: "datang",
        }),
      });

      const res = await bookingHandler(request);
      expect(res.status).toBe(201);

      const payload = await res.json();
      // Hanya ada reference, tidak ada echo data pribadi
      expect(payload.data).toEqual({ reference: "BKG-2611-001" });
      expect(payload.data).not.toHaveProperty("phone");
      expect(payload.data).not.toHaveProperty("full_name");
      expect(payload.data).not.toHaveProperty("complaint");
    });
  });

  describe("6. Penautan Tiket Testimoni Butuh Verifikasi Nomor HP", () => {
    const submit = (body: unknown) =>
      new Request("http://localhost/api/public/testimonials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

    beforeEach(() => {
      mockedRateLimit.mockResolvedValue({ ok: true, retryAfterSeconds: 0 });
    });

    it("tidak menautkan order bila nomor HP tidak disertakan", async () => {
      const insert = vi.fn().mockResolvedValue({ error: null });
      const from = vi.fn().mockReturnValue({ insert });

      mockedAdminClient.mockReturnValue({
        from,
      } as unknown as ReturnType<typeof createSupabaseAdminClient>);

      const res = await submitTestimonialHandler(
        submit({
          customer_name: "Budi Santoso",
          rating: 5,
          message: "Servis laptop cepat dan rapi",
          ticket_number: "NXD-2611-001-K9M4",
        }),
      );

      expect(res.status).toBe(201);
      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({ order_id: null }),
      );
      expect(from).not.toHaveBeenCalledWith("customers");
    });

    it("menautkan order hanya bila nomor HP sama dengan data pelanggan", async () => {
      const insert = vi.fn().mockResolvedValue({ error: null });
      const maybeSingle = (data: unknown) => () =>
        Promise.resolve({ data, error: null });
      const from = vi.fn((table: string) => {
        if (table === "service_orders") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: maybeSingle({
                  id: "order-1",
                  customer_id: "cust-1",
                }),
              }),
            }),
          };
        }
        if (table === "customers") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: maybeSingle({ phone: "+62 812-3456-7890" }),
              }),
            }),
          };
        }
        return { insert };
      });

      mockedAdminClient.mockReturnValue({
        from,
      } as unknown as ReturnType<typeof createSupabaseAdminClient>);

      const res = await submitTestimonialHandler(
        submit({
          customer_name: "Budi Santoso",
          phone: "0812-3456-7890",
          rating: 5,
          message: "Servis laptop cepat dan rapi",
          ticket_number: "NXD-2611-001-K9M4",
        }),
      );

      expect(res.status).toBe(201);
      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({ order_id: "order-1" }),
      );
    });
  });

  describe("7. Prinsip Fail-Closed pada Rate Limiting", () => {
    it("menolak akses publik jika service rate limit mengalami error database", async () => {
      // Simulasikan kegagalan database rate limiter (fail-closed)
      mockedRateLimit.mockResolvedValueOnce({
        ok: false,
        retryAfterSeconds: 30,
      });

      const request = new Request("http://localhost/api/public/service-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket_number: "NXD-2611-001-K9M4" }),
      });

      const res = await serviceStatusHandler(request);
      expect(res.status).toBe(429);
      expect(res.headers.get("Retry-After")).toBe("30");
      // Memastikan admin client DB tidak disentuh jika rate limit gagal
      expect(mockedAdminClient).not.toHaveBeenCalled();
    });
  });
});
