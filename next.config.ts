import type { NextConfig } from "next";

/** Foto galeri disimpan di bucket publik Supabase; tanpa ini next/image menolak URL-nya. */
function galleryRemotePatterns(): NonNullable<NextConfig["images"]>["remotePatterns"] {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!baseUrl) return [];

  try {
    return [
      {
        protocol: "https",
        hostname: new URL(baseUrl).hostname,
        pathname: "/storage/v1/object/public/gallery/**",
      },
    ];
  } catch {
    return [];
  }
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
    remotePatterns: galleryRemotePatterns(),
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
