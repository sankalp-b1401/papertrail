import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Without these two switches, `next dev` writes its own text into AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
