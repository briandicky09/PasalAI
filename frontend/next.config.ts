import type { NextConfig } from "next";

const apiOrigin = (() => {
  try {
    const raw = process.env.NEXT_PUBLIC_API_BASE_URL;
    return raw ? new URL(raw).origin : "";
  } catch {
    return "";
  }
})();

const s3Origin = (() => {
  try {
    const raw = process.env.NEXT_PUBLIC_S3_ORIGIN;
    return raw ? new URL(raw).origin : "";
  } catch {
    return "";
  }
})();

export function buildContentSecurityPolicy(
  env: string | undefined = process.env.NODE_ENV
): string {
  const isProd = env === "production";
  const connectSources = [
    "'self'",
    apiOrigin,
    s3Origin,
    ...(isProd ? [] : ["http://localhost:8000", "http://127.0.0.1:8000"]),
    "https:",
  ]
    .filter(Boolean)
    .join(" ");

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "worker-src 'self' blob:",
    `connect-src ${connectSources}`,
  ].join("; ");
}

export function buildSecurityHeaders(
  env: string | undefined = process.env.NODE_ENV
): Array<{ key: string; value: string }> {
  return [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy(env) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ];
}

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    const securityHeaders = buildSecurityHeaders();
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/app/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/ops/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
    ];
  },
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      canvas: false,
    };
    return config;
  },
};

export default nextConfig;
