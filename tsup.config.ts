import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { mcp: 'src/mcp/bin.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  clean: true,
});
