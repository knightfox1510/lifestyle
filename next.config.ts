import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
  // No plugins, no <base> hijacking, forms only post to this site, never framed. (Scripts aren't restricted:
  // Razorpay checkout and Next's own scripts need more care than a header can safely give.)
  { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" },
];

const nextConfig: NextConfig = {
  // Which version of the site an error came from (see lib/report-error).
  env: { NEXT_PUBLIC_BUILD: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "" },
  // Every screen here is per-user and session-bound, so we use classic dynamic
  // rendering instead of Cache Components / partial prerendering.
  turbopack: {
    // sql.js (reads Health Connect exports in the browser) mentions Node's fs/path/crypto in code that only runs under Node.
    resolveAlias: {
      fs: { browser: "./src/lib/shims/empty.ts" },
      path: { browser: "./src/lib/shims/empty.ts" },
      crypto: { browser: "./src/lib/shims/empty.ts" },
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The 3D exercise files are large and rarely change.
      { source: "/exercise3d/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }] },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
