import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
  experimental: {
    serverActions: {
      // The logo upload on /settings allows up to 2 MB (lib/company/profile.ts), plus form overhead.
      bodySizeLimit: "3mb",
    },
  },
  // Jobs were renamed Projects in Phase 5: old /jobs addresses and bookmarks still work.
  async redirects() {
    return [
      { source: "/jobs", destination: "/projects", permanent: true },
      { source: "/jobs/:path*", destination: "/projects/:path*", permanent: true },
    ];
  },
};

export default nextConfig;
