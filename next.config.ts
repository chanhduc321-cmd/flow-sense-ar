import type { NextConfig } from "next"

const devTunnelHost =
  process.env.PANTRYLENS_DEV_TUNNEL_HOST?.trim() ||
  process.env.NUTRISIGHT_DEV_TUNNEL_HOST?.trim()

const nextConfig: NextConfig = {
  allowedDevOrigins: devTunnelHost ? [devTunnelHost] : [],
}

export default nextConfig
