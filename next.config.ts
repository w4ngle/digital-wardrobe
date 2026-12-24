import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    '/api/telegram/outfit-card/*': ['./public/demo-items/*.webp'],
  },
};

export default nextConfig;
