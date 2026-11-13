import type { NextConfig } from "next";

const backendPort = process.env.BACKEND_PORT || (process.env.NODE_ENV === "production" ? "8081" : "8080");

const nextConfig: NextConfig = {
  output: "standalone",
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `http://127.0.0.1:${backendPort}/api/:path*`,
      },
      {
        source: "/health",
        destination: `http://127.0.0.1:${backendPort}/health`,
      },
    ];
  },
};

export default nextConfig;
