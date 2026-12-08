import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pg usa módulos de Node: que no lo empaquete
  serverExternalPackages: ["pg"],
  images: { unoptimized: true },
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
