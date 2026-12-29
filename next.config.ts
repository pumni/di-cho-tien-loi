import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_BUILD_DIR ?? ".next",
  typedRoutes: true,
  reactCompiler: true,
  experimental: {
    typedEnv: true,
    turbopackRustReactCompiler: true,
  },
};

export default nextConfig;
