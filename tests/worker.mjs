import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

test('local Worker serves health and all six MCP tools', { timeout: 120_000 }, async () => {
  const port = 8799;
  const process = spawn('node', ['node_modules/wrangler/bin/wrangler.js', 'dev', '--local', '--ip', '127.0.0.1', '--port', String(port)], {
    env: { ...globalThis.process.env, XDG_CONFIG_HOME: globalThis.process.cwd() + '/.wrangler',
      WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const endpoint = new URL(`http://127.0.0.1:${port}/mcp`);
  try {
    let ready = false;
    for (let i = 0; i < 80; i++) {
      try {
        const response = await fetch(new URL('/health', endpoint), { signal: AbortSignal.timeout(1000) });
        if (response.ok) { assert.deepEqual(await response.json(), { status: 'ok', service: 'opennames' }); ready = true; break; }
      } catch {}
      await delay(250);
    }
    assert.ok(ready, 'Worker did not start');
    assert.equal((await fetch(new URL('/unknown', endpoint))).status, 404);
    assert.equal((await fetch(endpoint)).status, 405);
    assert.equal((await fetch(endpoint, { method: 'POST', headers: { origin: 'https://other.example' } })).status, 403);
    const client = new Client({ name: 'opennames-worker-test', version: '1.0.0' });
    try {
      await client.connect(new StreamableHTTPClientTransport(endpoint));
      const list = await client.listTools();
      assert.deepEqual(list.tools.map(x => x.name).sort(),
        ['domain_bulk', 'domain_lookup', 'name_check', 'npm_lookup', 'pypi_lookup', 'supported_tlds']);
      for (const [name, args] of [
        ['domain_lookup', { domain: 'example.com' }],
        ['domain_bulk', { domains: ['example.com'] }],
        ['npm_lookup', { name: 'react' }],
        ['pypi_lookup', { name: 'requests' }],
        ['name_check', { name: 'example', tlds: ['com'] }],
        ['supported_tlds', {}],
      ]) {
        const result = await client.callTool({ name, arguments: args });
        assert.ok(!result.isError, name);
        assert.ok(result.structuredContent, name);
        assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
        if (name === 'domain_lookup') assert.equal(result.structuredContent.status, 'registered');
        if (name === 'domain_bulk') assert.equal(result.structuredContent.results[0].status, 'registered');
        if (name === 'npm_lookup' || name === 'pypi_lookup') assert.equal(result.structuredContent.status, 'exists');
        if (name === 'name_check') assert.equal(result.structuredContent.domains[0].status, 'registered');
        if (name === 'supported_tlds') assert.ok(result.structuredContent.tlds.some(item => item.tld === 'com'));
      }
    } finally { await client.close(); }
  } finally {
    process.kill();
  }
});
