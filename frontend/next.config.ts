import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["pino-pretty", "lokijs", "encoding"],
};

export default nextConfig;
