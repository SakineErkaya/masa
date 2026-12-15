import type { NextConfig } from "next";

// Where the NestJS API runs. Read at build time: rewrites are baked into the build output.
const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  // @repo/ui ships raw .tsx (no build step); let Next compile it
  transpilePackages: ["@repo/ui"],
  async rewrites() {
    // Browser talks only to this origin; /api/* is forwarded to the API.
    // Same origin means first-party cookies and no CORS. Next's own route
    // handlers under app/api (e.g. /api/auth/renew) are matched first.
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
