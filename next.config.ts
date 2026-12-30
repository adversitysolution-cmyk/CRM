import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";
// Only force HTTPS when the app is really served over HTTPS; otherwise the browser
// would request every script and stylesheet over a port nothing is listening on.
const servedOverHttps = isProduction && (process.env.APP_URL ?? "").startsWith("https://");
const jitsiOrigin = (() => {
  try {
    const url = new URL(
      process.env.JITSI_PUBLIC_URL || "https://meet.dotspeaks.com",
    );
    return url.protocol === "https:"
      ? url.origin
      : "https://meet.dotspeaks.com";
  } catch {
    return "https://meet.dotspeaks.com";
  }
})();
const videoRoomHeaders = [
  {
    key: "Permissions-Policy",
    value: `camera=(self "${jitsiOrigin}"), microphone=(self "${jitsiOrigin}"), geolocation=()`,
  },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Cache-Control", value: "private, no-store" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: "standalone",
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
    // Keep recently visited pages in the browser so going back and forth feels instant.
    // Saving anything clears this cache, so pages you open again are instant without going stale.
    staleTimes: { dynamic: 120, static: 300 },
    // Uses less memory while building, which matters on small servers.
    webpackMemoryOptimizations: true,
    optimizePackageImports: ["lucide-react", "date-fns", "@xyflow/react"],
  },
  outputFileTracingIncludes: {
    // pdfkit loads its font files by name at run time, which file tracing cannot see.
    "*": ["node_modules/.prisma/client/**", "node_modules/@prisma/client/**", "node_modules/pdfkit/js/**"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          ...(servedOverHttps
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=31536000; includeSubDomains",
                },
              ]
            : []),
        ],
      },
      {
        source: "/f/:id",
        headers: [
          { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
        ],
      },
      {
        // The website snippet is loaded from customers' own sites and reports back to us from there.
        source: "/api/track/:path*",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
      {
        // Product photos are embedded in emails and other sites, so they may be loaded from anywhere.
        source: "/api/product-images/:fileId",
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
      {
        source: "/meet/host/:bookingId",
        headers: videoRoomHeaders,
      },
      {
        source: "/book/manage/:token/join",
        headers: videoRoomHeaders,
      },
      {
        source: "/dashboard/:path*",
        headers: [{ key: "X-Frame-Options", value: "DENY" }],
      },
      {
        source: "/admin/:path*",
        headers: [{ key: "X-Frame-Options", value: "DENY" }],
      },
      {
        // API responses are JSON or signed payloads, never pages, so they may not load anything at all.
        source: "/api/:path*",
        headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" }],
      },
      {
        source: "/api/hooks/:path*",
        headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
      },
    ];
  },
};

export default nextConfig;
