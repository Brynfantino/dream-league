import type { NextConfig } from "next";

const LEGACY_LEAGUE_PATHS = [
  "/dashboard",
  "/league-table",
  "/matchday-centre",
  "/team-page",
  "/player-directory",
  "/player-page",
  "/transfer-centre",
  "/cup-centre",
  "/commissioner-console",
] as const;

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Local preview from 127.0.0.1 (computer-use / curl) needs HMR allowed.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  async redirects() {
    return [
      {
        source: "/trophy-room",
        destination: "/l/dream-league/dream-league-history/trophy-room",
        permanent: true,
      },
      {
        source: "/all-time-table",
        destination: "/l/dream-league/dream-league-history/all-time-table",
        permanent: true,
      },
      ...LEGACY_LEAGUE_PATHS.map((path) => ({
        source: path,
        destination: `/l/dream-league${path}`,
        permanent: false,
      })),
      {
        source: "/dream-league-history",
        destination: "/l/dream-league/dream-league-history",
        permanent: false,
      },
      {
        source: "/dream-league-history/:path*",
        destination: "/l/dream-league/dream-league-history/:path*",
        permanent: false,
      },
    ];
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
