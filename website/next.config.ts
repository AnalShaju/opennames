import type { NextConfig } from 'next';
import { endpointUrl } from '../src/mcp/config';

// Validated here so a bad MCP_URL fails the build, using the same rule as the server.
const url = process.env.MCP_URL;

const config: NextConfig = {
  output: 'export',
  // Both stop `next dev` writing AGENTS.md into the repository.
  agentRules: false,
  experimental: { agentUpgrade: false },
  env: { MCP_URL: url === undefined ? '' : endpointUrl(url).href },
  // The repository root has its own lockfile; keep Next inside this package.
  turbopack: { root: __dirname },
};

export default config;
