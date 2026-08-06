import type { NextConfig } from "next";

const nextConfig = {
  transpilePackages: ["@jewellery/config", "@jewellery/contracts"],
} satisfies NextConfig;

export default nextConfig;
