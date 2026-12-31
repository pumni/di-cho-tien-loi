import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_BUILD_DIR ?? ".next",
  typedRoutes: true,
  reactCompiler: true,
  experimental: {
    typedEnv: true,
    turbopackRustReactCompiler: true,
    staleTimes: {
      dynamic: 30,
      static: 60,
    },
  },
};

export default nextConfig;
