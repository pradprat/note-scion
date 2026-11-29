const path = require("node:path");

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  experimental: {
    staleTimes: { dynamic: 30 },
    dynamicOnHover: true,
  },
  webpack(config) {
    config.resolve.alias = {
      ...config.resolve.alias,
      "@tiptap/y-tiptap$": path.join(__dirname, "src/lib/stubs/y-tiptap.ts"),
      "@tiptap/extension-collaboration$": path.join(__dirname, "src/lib/stubs/tiptap-collaboration.ts"),
    };
    return config;
  },
  async redirects() {
    return [
      { source: "/notes", destination: "/", permanent: true },
      { source: "/notes/:path*", destination: "/:path*", permanent: true },
      {
        source: "/demo/:id([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})",
        destination: "/demo?page=:id",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
