import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import packageInfo from '../../package.json' with { type: 'json' };
import { bulkInput, nameCheckInput } from '../core/composite.js';
import type { createEngine } from '../core/index.js';

const annotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: true };
const domainInput = z.strictObject({ domain: z.string() });
const packageInput = z.strictObject({ name: z.string() });
const emptyInput = z.strictObject({});
// MCP tool inputs must describe a top-level object. The core union describes which object forms are accepted.
const bulkSchema = bulkInput['~standard'];
const bulkToolInput: Pick<typeof bulkInput, '~standard'> = {
  '~standard': {
    ...bulkSchema,
    jsonSchema: {
      ...bulkSchema.jsonSchema,
      input: (options) => ({ ...bulkSchema.jsonSchema.input(options), type: 'object' }),
    },
  },
};

function toolResult(result: object) {
  return { structuredContent: result, content: [{ type: 'text' as const, text: JSON.stringify(result) }] };
}

export function createMcpTools(engine: ReturnType<typeof createEngine>) {
  const server = new McpServer({ name: packageInfo.name, version: packageInfo.version }, {
    capabilities: { tools: { listChanged: false } },
  });

  server.registerTool('domain_lookup', {
    annotations,
    description: 'Look up registration details for one domain, such as example.com.', inputSchema: domainInput,
  }, async ({ domain }) => toolResult(await engine.domainLookup(domain)));

  server.registerTool('domain_bulk', {
    annotations,
    description: 'Look up 1 to 25 domains, or one bare name across 1 to 25 domain extensions.', inputSchema: bulkToolInput,
  }, async (input) => toolResult(await engine.domainBulk(input)));

  server.registerTool('npm_lookup', {
    annotations,
    description: 'Look up a public npm package by name, including scoped names.', inputSchema: packageInput,
  }, async ({ name }) => toolResult(await engine.npmLookup(name)));

  server.registerTool('pypi_lookup', {
    annotations,
    description: 'Look up a public PyPI project by name.', inputSchema: packageInput,
  }, async ({ name }) => toolResult(await engine.pypiLookup(name)));

  server.registerTool('name_check', {
    annotations,
    description: 'Check a name across domains, npm, and PyPI. Default domain extensions are com, net, and org.', inputSchema: nameCheckInput,
  }, async (input) => toolResult(await engine.nameCheck(input)));

  server.registerTool('supported_tlds', {
    annotations,
    description: 'List supported domain extensions and their lookup methods.', inputSchema: emptyInput,
  }, async () => toolResult(await engine.supportedTlds()));

  return server;
}
