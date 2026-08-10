import type { NextConfig } from "next";

const nextConfig = {
  agentRules: false,
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  transpilePackages: ["@jewellery/config", "@jewellery/contracts"],
} satisfies NextConfig;

export default nextConfig;
