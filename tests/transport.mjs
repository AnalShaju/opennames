import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

// Opt-in integration test against the configured HTTPS deployment and public registries.
test('the remote endpoint exposes six working tools over Streamable HTTP', { timeout: 90_000 }, async t => {
  assert.ok(process.env.MCP_URL, 'Set MCP_URL to the HTTPS endpoint to test');
  const endpoint = new URL(process.env.MCP_URL);
  assert.equal(endpoint.protocol, 'https:');
  assert.equal(endpoint.href, endpoint.origin + '/mcp');
  const client = new Client({ name: 'opennames-smoke', version: '1.0.0' });
  t.after(() => client.close());
  await client.connect(new StreamableHTTPClientTransport(endpoint));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), [
    'domain_bulk', 'domain_lookup', 'name_check', 'npm_lookup', 'pypi_lookup', 'supported_tlds',
  ]);

  async function call(name, args) {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, JSON.stringify(result.content));
    const data = result.structuredContent;
    assert.ok(data);
    assert.deepEqual(JSON.parse(result.content[0].text), data);
    t.diagnostic(name + ' returned matching text and structured content');
    return data;
  }

  const domain = await call('domain_lookup', { domain: 'example.com' });
  assert.equal(domain.status, 'registered');
  assert.ok(domain.sourceUrls.length >= 2 && Number.isFinite(Date.parse(domain.checkedAt)));
  const batch = await call('domain_bulk', { domains: ['example.com', 'example.net'] });
  assert.deepEqual(batch.results.map(item => item.status), ['registered', 'registered']);
  assert.equal((await call('npm_lookup', { name: '@sindresorhus/is' })).status, 'exists');
  assert.equal((await call('pypi_lookup', { name: 'typing-extensions' })).status, 'exists');
  const combined = await call('name_check', { name: 'example', tlds: ['com'] });
  assert.equal(combined.domains[0].status, 'registered');
  assert.equal(combined.npm.status, 'exists');
  assert.equal(combined.pypi.status, 'exists');
  const supported = await call('supported_tlds', {});
  assert.ok(supported.tlds.some(entry => entry.tld === 'com' && entry.method === 'rdap'));
  assert.equal((await call('domain_lookup', { domain: 'https://example.com' })).status, 'invalid');
});
