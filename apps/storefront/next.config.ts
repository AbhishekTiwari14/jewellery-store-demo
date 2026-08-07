import type { NextConfig } from "next";

const nextConfig = {
  agentRules: false,
  transpilePackages: ["@jewellery/config", "@jewellery/contracts"],
} satisfies NextConfig;

export default nextConfig;
