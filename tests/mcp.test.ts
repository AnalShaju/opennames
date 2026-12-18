import { once } from 'node:events';
import { request } from 'node:http';
import { expect, it, vi } from 'vitest';
import { createMcpServer } from '../src/mcp/http.js';

const metadata = { input: 'example.com', normalizedName: 'example.com', sourceUrls: [], checkedAt: '2026-12-15T00:00:00.000Z' };
const domain = { ...metadata, status: 'registered', data: { registrar: null, createdAt: null, expiresAt: null, ageDays: null, nameservers: null } };
const npm = { ...metadata, status: 'exists', data: { name: 'example', version: null, description: null, repositoryUrl: null } };
const pypi = { ...metadata, status: 'exists', data: { name: 'example', version: null, summary: null, requiresPython: null, projectUrls: {} } };

function fakeEngine() {
  return {
    domainLookup: vi.fn().mockResolvedValue(domain),
    domainBulk: vi.fn().mockResolvedValue({ results: [domain] }),
    npmLookup: vi.fn().mockResolvedValue(npm),
    pypiLookup: vi.fn().mockResolvedValue(pypi),
    nameCheck: vi.fn().mockResolvedValue({ domains: [domain], npm, pypi }),
    supportedTlds: vi.fn().mockResolvedValue({ tlds: [{ tld: 'com', method: 'rdap' }], sourceUrls: [], checkedAt: metadata.checkedAt }),
  };
}

async function withServer(test: (url: URL, engine: ReturnType<typeof fakeEngine>) => Promise<void>, options = {}) {
  const engine = fakeEngine();
  const server = createMcpServer(engine, { endpoint: new URL('https://mcp.example.org/mcp'), ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing loopback port');
    await test(new URL(`http://127.0.0.1:${address.port}/mcp`), engine);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

function send(url: URL, body: string, headers: Record<string,string> = {}, chunked = false) {
  return new Promise<Response>((resolve, reject) => {
    const req = request(url, {
      method: 'POST',
      headers: { host: 'mcp.example.org', 'content-type': 'application/json',
        accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18', ...headers },
      signal: AbortSignal.timeout(3_000),
    }, response => {
      const parts: Buffer[] = [];
      response.on('data', chunk => parts.push(chunk));
      response.once('error', reject);
      response.once('end', () => resolve(new Response(Buffer.concat(parts), {
        status: response.statusCode, headers: response.headers as HeadersInit,
      })));
    });
    req.once('error', reject);
    if (chunked) req.write(body);
    req.end(chunked ? undefined : body);
  });
}

const list = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });

async function rpc(url: URL, method: string, params?: Record<string, unknown>) {
  const response = await send(url, JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }));
  const body = await response.text();
  const message = response.headers.get('content-type')?.includes('text/event-stream')
    ? body.split(/\r?\n/).find((line) => line.startsWith('data:'))?.slice(5)
    : body;
  return { response, message: JSON.parse(message ?? 'null') };
}

it('advertises exactly six tools with object input and works without a session ID', async () => {
  await withServer(async (url) => {
    const initialized = await rpc(url, 'initialize', {
      protocolVersion: '2025-06-18', clientInfo: { name: 'opennames-test', version: '1.0.0' }, capabilities: {},
    });
    expect(initialized.message.result.serverInfo.name).toBe('opennames');
    expect(initialized.message.result.capabilities.tools.listChanged).toBe(false);
    expect(initialized.response.headers.get('mcp-session-id')).toBeNull();

    const listed = await rpc(url, 'tools/list');
    expect(listed.response.status).toBe(200);
    expect(listed.response.headers.get('mcp-session-id')).toBeNull();
    const tools = listed.message.result.tools as { name: string; inputSchema: { type: string } }[];
    expect(tools.map(({ name }) => name).sort()).toEqual([
      'domain_bulk', 'domain_lookup', 'name_check', 'npm_lookup', 'pypi_lookup', 'supported_tlds',
    ]);
    expect(tools.every((tool) => tool.inputSchema.type === 'object')).toBe(true);

    for (const { name, description } of listed.message.result.tools as { name: string; description: string }[]) {
      if (name === 'supported_tlds') {
        expect(description).toContain('Support does not mean any name is free');
        continue;
      }
      expect(description).toContain('"No registration record found"');
      expect(description).toContain('checkedAt');
      if (name.startsWith('domain') || name === 'name_check') expect(description).toContain('never call the domain available');
      if (name !== 'domain_lookup' && name !== 'domain_bulk') expect(description).toContain('does not mean the name can be published');
    }
    for (const tool of tools) {
      expect(tool).toMatchObject({ annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true } });
    }
  });
});

it('routes all six tools and returns the same engine data as structured content and JSON text', async () => {
  await withServer(async (url, engine) => {
    const calls: [string, Record<string, unknown>, keyof typeof engine, unknown[]][] = [
      ['domain_lookup', { domain: 'example.com' }, 'domainLookup', ['example.com']],
      ['domain_bulk', { domains: ['example.com'] }, 'domainBulk', [{ domains: ['example.com'] }]],
      ['domain_bulk', { name: 'example', tlds: ['com'] }, 'domainBulk', [{ name: 'example', tlds: ['com'] }]],
      ['npm_lookup', { name: '@scope/example' }, 'npmLookup', ['@scope/example']],
      ['pypi_lookup', { name: 'example' }, 'pypiLookup', ['example']],
      ['name_check', { name: 'example', tlds: ['org'] }, 'nameCheck', [{ name: 'example', tlds: ['org'] }]],
      ['supported_tlds', {}, 'supportedTlds', []],
    ];
    for (const [name, args, method, expected] of calls) {
      const { response, message } = await rpc(url, 'tools/call', { name, arguments: args });
      expect(response.status).toBe(200);
      expect(response.headers.get('mcp-session-id')).toBeNull();
      expect(engine[method]).toHaveBeenLastCalledWith(...expected);
      const fixture = await engine[method].mock.results.at(-1)?.value;
      expect(message.result.structuredContent).toEqual(fixture);
      expect(message.result.content).toEqual([{ type: 'text', text: JSON.stringify(fixture) }]);
    }
  });
});

it.each([
  ['domain_lookup', { domain: 42 }],
  ['domain_bulk', { domains: ['example.com'], name: 'example', tlds: ['com'] }],
  ['domain_bulk', { domains: Array(26).fill('example.com') }],
  ['name_check', { name: 'example', tlds: [] }],
  ['supported_tlds', { unexpected: true }],
])('rejects arguments for %s before calling the engine', async (name, args) => {
  await withServer(async (url, engine) => {
    const { message } = await rpc(url, 'tools/call', { name, arguments: args });
    expect(Boolean(message.error || message.result?.isError)).toBe(true);
    for (const lookup of Object.values(engine)) expect(lookup).not.toHaveBeenCalled();
  });
});

it('requires the configured host and rejects unknown browser origins', async () => {
  await withServer(async url => {
    const rejected: Record<string, string>[] = [{ host: 'other.example' }, { origin: 'https://other.example' }, { origin: 'null' }];
    for (const headers of rejected) {
      expect((await send(url, list, headers)).status).toBe(403);
    }
    expect((await send(url, list, { origin: 'https://mcp.example.org' })).status).toBe(200);
    expect((await send(new URL('/other', url), list)).status).toBe(404);
  });
});

it.each([true, false])('limits both streamed and declared request bodies (chunked %s)', async chunked => {
  await withServer(async (url, engine) => {
    expect((await send(url, ' '.repeat(16_385), {}, chunked)).status).toBe(413);
    expect(engine.domainLookup).not.toHaveBeenCalled();
  });
});

it('ignores untrusted forwarding headers, supplies backoff and renews the quota', async () => {
  let clock = 0;
  await withServer(async url => {
    expect((await send(url, list)).status).toBe(200);
    const blocked = await send(url, list, { 'x-real-ip': '192.0.2.1', 'x-forwarded-for': '192.0.2.2' });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('60');
    clock += 60_000;
    expect((await send(url, list)).status).toBe(200);
  }, { perMinute: 1, now: () => clock });
});

it('uses only a single client address supplied by the configured proxy', async () => {
  await withServer(async url => {
    expect((await send(url, list)).status).toBe(403);
    expect((await send(url, list, { 'x-real-ip': 'a,b' })).status).toBe(403);
    for (const [ip, status] of [['192.0.2.1', 200], ['192.0.2.2', 200], ['192.0.2.1', 429]] as const) {
      expect((await send(url, list, { 'x-real-ip': ip })).status).toBe(status);
    }
  }, { perMinute: 1, proxyIp: '127.0.0.1' });
});

it('rejects JSON-RPC batches before they can multiply a single request into many lookups', async () => {
  await withServer(async (url, engine) => {
    const calls = [1, 2].map(id => ({ jsonrpc: '2.0', id, method: 'tools/call',
      params: { name: 'domain_lookup', arguments: { domain: 'example.com' } } }));
    const response = await send(url, JSON.stringify(calls));
    expect(response.status).toBe(400);
    expect(engine.domainLookup).not.toHaveBeenCalled();
  });
});

it('keeps capacity reserved for unfinished work after a client disconnects', async () => {
  await withServer(async (url, engine) => {
    let finish!: () => void;
    engine.domainLookup.mockReturnValueOnce(new Promise(resolve => { finish = () => resolve(domain); }));
    const req = request(url, { method: 'POST', headers: {
      host: 'mcp.example.org', 'content-type': 'application/json',
      accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18',
    } });
    req.on('error', () => {});
    req.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call',
      params: { name: 'domain_lookup', arguments: { domain: 'example.com' } } }));
    try {
      await vi.waitFor(() => expect(engine.domainLookup).toHaveBeenCalledOnce());
      const closed = new Promise(resolve => req.once('close', resolve));
      req.destroy();
      await closed;
      expect((await send(url, list)).status).toBe(503);
    } finally {
      finish();
    }
    await vi.waitFor(async () => expect((await send(url, list)).status).toBe(200));
  }, { maxActive: 1 });
});

it('bounds active requests across clients and releases capacity after completion', async () => {
  await withServer(async (url, engine) => {
    let finish!: () => void;
    engine.domainLookup.mockReturnValueOnce(new Promise(resolve => { finish = () => resolve(domain); }));
    const pending = rpc(url, 'tools/call', { name: 'domain_lookup', arguments: { domain: 'example.com' } });
    await vi.waitFor(() => expect(engine.domainLookup).toHaveBeenCalledOnce());
    const busy = await send(url, list);
    finish();
    expect((await pending).response.status).toBe(200);
    expect(busy.status).toBe(503);
    expect((await send(url, list)).status).toBe(200);
  }, { maxActive: 1 });
});
