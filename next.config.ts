import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: {agentUpgrade:false},
  ...(process.env.RECLAIM_STANDALONE==="1" ? {output:"standalone" as const} : {}),
  outputFileTracingRoot: process.cwd(),
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["firebase-admin", "tesseract.js"],
  outputFileTracingIncludes: {
    "/api/invoices/extract": ["./node_modules/@tesseract.js-data/eng/4.0.0_best_int/*", "./node_modules/tesseract.js-core/*", "./node_modules/tesseract.js/src/**"],
  },
};

export default nextConfig;
