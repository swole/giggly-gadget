import type { NextConfig } from "next";
import { OPTIMISED_HOSTS } from "./lib/images";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: OPTIMISED_HOSTS.map((hostname) => ({ protocol: "https" as const, hostname })),
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  experimental: {
    // A tab visited in the last few minutes repaints from memory; live data then catches up
    // over Realtime and the refresh each screen does when it mounts.
    staleTimes: { dynamic: 120, static: 300 },
    viewTransition: true,
  },
};

export default nextConfig;
