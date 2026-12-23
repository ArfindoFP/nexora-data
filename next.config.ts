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
 * Header keamanan global. CSP belum disertakan karena perlu inventaris skrip,
 * font, gambar, dan koneksi eksternal; kebijakan yang salah mematikan situs.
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
