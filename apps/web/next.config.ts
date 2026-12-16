import type { NextConfig } from "next";
import { API_URL } from "./src/shared/config";

const nextConfig: NextConfig = {
  // @repo/ui ships raw .tsx (no build step); let Next compile it
  transpilePackages: ["@repo/ui"],
  // The floating "N" badge covered a button of the guest menu on phones. Errors still show up.
  devIndicators: false,
  async rewrites() {
    // Browser talks only to this origin; /api/* is forwarded to the API.
    // Same origin means first-party cookies and no CORS. Next's own route
    // handlers under app/api (e.g. /api/auth/renew) are matched first.
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;
