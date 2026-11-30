import type { NextConfig } from "next"

const basePath = "/de-keyword-xuanpin"

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  assetPrefix: basePath,
  trailingSlash: true,
  images: { unoptimized: true },
}

export default nextConfig
