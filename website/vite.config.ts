import { defineConfig } from 'vite';
import { endpointUrl } from '../src/mcp/config.js';

const url = process.env.MCP_URL;
export default defineConfig({
  define: {
    'import.meta.env.MCP_URL': JSON.stringify(url === undefined ? '' : endpointUrl(url).href),
  },
});
