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

// Each description must stand on its own, since a client may show a model only the tool it is calling.
const reporting = [
  'Show one line per result: name, status, then key details or the reason.',
  'Cite sourceUrls and checkedAt, the time the registry was asked (results may be cached).',
  'Say "not reported" for null fields; never fill them in.',
].join(' ');
const domainStatuses = [
  'registered: a record exists.',
  'not_found: say "No registration record found"; never call the domain available to register or buy.',
  'rate_limited, unsupported, unknown: status was not determined.',
  'lookupMethod is rdap or whois.',
].join(' ');
const packageStatuses = [
  'exists: the package is published.',
  'not_found: say "No registration record found"; it does not mean the name can be published.',
  'rate_limited, unknown: status was not determined.',
].join(' ');
const describe = (...parts: string[]) => parts.join(' ');

function toolResult(result: object) {
  return { structuredContent: result, content: [{ type: 'text' as const, text: JSON.stringify(result) }] };
}

export function createMcpTools(engine: ReturnType<typeof createEngine>) {
  const server = new McpServer({ name: packageInfo.name, version: packageInfo.version }, {
    capabilities: { tools: { listChanged: false } },
  });

  server.registerTool('domain_lookup', {
    annotations,
    description: describe('Look up registration details for one domain, such as example.com.', domainStatuses, reporting),
    inputSchema: domainInput,
  }, async ({ domain }) => toolResult(await engine.domainLookup(domain)));

  server.registerTool('domain_bulk', {
    annotations,
    description: describe('Look up 1 to 25 domains, or one bare name across 1 to 25 domain extensions.', domainStatuses, reporting),
    inputSchema: bulkToolInput,
  }, async (input) => toolResult(await engine.domainBulk(input)));

  server.registerTool('npm_lookup', {
    annotations,
    description: describe('Look up a public npm package by name, including scoped names.', packageStatuses, reporting),
    inputSchema: packageInput,
  }, async ({ name }) => toolResult(await engine.npmLookup(name)));

  server.registerTool('pypi_lookup', {
    annotations,
    description: describe('Look up a public PyPI project by name.', packageStatuses, reporting),
    inputSchema: packageInput,
  }, async ({ name }) => toolResult(await engine.pypiLookup(name)));

  server.registerTool('name_check', {
    annotations,
    description: describe('Check a name across domains, npm, and PyPI. Default domain extensions are com, net, and org.',
      'For domains,', domainStatuses, 'For npm and PyPI,', packageStatuses, reporting),
    inputSchema: nameCheckInput,
  }, async (input) => toolResult(await engine.nameCheck(input)));

  server.registerTool('supported_tlds', {
    annotations,
    description: describe('List supported domain extensions and whether each is looked up with RDAP or WHOIS.',
      'Support does not mean any name is free. The list has over a thousand entries, so answer about the extensions asked instead of printing it.',
      'If a status field is present, the list is incomplete; give its reason.'),
    inputSchema: emptyInput,
  }, async () => toolResult(await engine.supportedTlds()));

  return server;
}
