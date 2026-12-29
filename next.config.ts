import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typedRoutes: true,
  reactCompiler: true,
  experimental: {
    typedEnv: true,
    turbopackRustReactCompiler: true,
  },
};

export default nextConfig;
