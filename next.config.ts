import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hides the round Next.js badge that `next dev` puts on every page.
  devIndicators: false,
  // Without these two switches, `next dev` writes its own text into AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
