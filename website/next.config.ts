import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'export',
  // Both stop `next dev` writing AGENTS.md into the repository.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The repository root has its own lockfile; keep Next inside this package.
  turbopack: { root: __dirname },
};

export default config;
