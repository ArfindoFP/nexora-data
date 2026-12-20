/**
 * Simulasi audit keamanan: perlindungan brute-force dan audit kebocoran data.
 * Jalankan: node scripts/verify-public-security.mjs [baseUrl]
 * Default baseUrl: http://localhost:3000
 */

const baseUrl = process.argv[2] || "http://localhost:3000";

console.log(`Menguji endpoint publik di ${baseUrl}...`);

const FORBIDDEN_WORDS = [
  "customer_name",
  "phone",
  "complaint",
  "diagnosis",
  "total_amount",
  "cost_price",
  "serial_number",
  "customer_id",
  "password",
  "secret",
];

async function checkDataLeak(endpoint, method, body) {
  try {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });

    const text = await res.text();

    // Cek apakah ada field terlarang yang bocor
    const leaked = [];
    for (const word of FORBIDDEN_WORDS) {
      if (text.includes(`"${word}"`)) {
        leaked.push(word);
      }
    }

    if (leaked.length > 0) {
      console.error(`[FAIL] Kebocoran data pada ${endpoint}: terdeteksi field [${leaked.join(", ")}]`);
      return false;
    }

    console.log(`[PASS] ${endpoint} aman dari kebocoran data (HTTP ${res.status}).`);
    return true;
  } catch (err) {
    console.warn(`[SKIP] Server ${baseUrl} tidak aktif (${err.message}). Jalankan dev server dulu.`);
    return null;
  }
}

async function testBruteForce(endpoint, validPayload) {
  console.log(`\nMenjalankan simulasi serangan brute force pada ${endpoint} (25 request cepat)...`);
  let hit429 = false;
  let retryAfter = null;

  try {
    for (let i = 1; i <= 25; i++) {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.77", // IP uji terisolasi
        },
        body: JSON.stringify(validPayload),
      });

      if (res.status === 429) {
        hit429 = true;
        retryAfter = res.headers.get("Retry-After");
        console.log(`[PASS] Request ke-${i} berhasil diblokir dengan HTTP 429 (Retry-After: ${retryAfter} detik).`);
        break;
      }
    }

    if (!hit429) {
      console.warn(`[WARN] 25 request lolos tanpa HTTP 429. Pastikan RPC rate_limits aktif dan IP header diteruskan.`);
      return false;
    }

    return true;
  } catch (err) {
    console.warn(`[SKIP] Server ${baseUrl} tidak aktif (${err.message}).`);
    return null;
  }
}

// 1. Audit kebocoran data respons
await checkDataLeak("/api/public/testimonials", "GET");
await checkDataLeak("/api/public/service-status", "POST", { ticket_number: "NXD-2611-001-K9M4" });
await checkDataLeak("/api/public/warranty", "POST", {
  ticket_number: "NXD-2611-001-K9M4",
  phone: "08123456789",
});

// 2. Simulasi brute force
await testBruteForce("/api/public/service-status", { ticket_number: "NXD-2611-001-K9M4" });
