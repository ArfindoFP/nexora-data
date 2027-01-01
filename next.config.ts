import type { NextConfig } from "next";

/**
 * Foto pelanggan boleh berasal dari bucket galeri Supabase atau foto profil Google.
 * Tanpa daftar ini next/image menolak URL-nya.
 */
function imageRemotePatterns(): NonNullable<NextConfig["images"]>["remotePatterns"] {
  const patterns: NonNullable<NextConfig["images"]>["remotePatterns"] = [
    { protocol: "https", hostname: "*.googleusercontent.com", pathname: "/**" },
  ];

  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!baseUrl) return patterns;

  try {
    patterns.push({
      protocol: "https",
      hostname: new URL(baseUrl).hostname,
      pathname: "/storage/v1/object/public/gallery/**",
    });
  } catch {
    // URL env rusak; pattern Supabase dilewati, situs tetap jalan.
  }

  return patterns;
}

/**
 * Header keamanan global. CSP ditambahkan sebagai defense-in-depth;
 * 'unsafe-inline' & 'unsafe-eval' dibutuhkan Next.js runtime dan GA.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https://*.supabase.co https://*.googleusercontent.com",
      "connect-src 'self' https://*.supabase.co https://www.google-analytics.com",
      "font-src 'self' data:",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/s/:code",
        destination: "/cek-status?kode=:code",
        permanent: true,
      },
      {
        source: "/S/:code",
        destination: "/cek-status?kode=:code",
        permanent: true,
      },
    ];
  },
  /* other config here */
  /* config options here */
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  experimental: {
    globalNotFound: true,
  },
  images: {
    remotePatterns: imageRemotePatterns(),
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
