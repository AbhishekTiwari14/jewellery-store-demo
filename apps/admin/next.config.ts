import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const nextConfig = {
  agentRules: false,
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  output: "standalone",
  outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  transpilePackages: ["@jewellery/config", "@jewellery/contracts"],
} satisfies NextConfig;

export default nextConfig;
