/// <reference types="@cloudflare/workers-types" />
import { createMcpHandler } from '@modelcontextprotocol/server';
import { connect } from 'cloudflare:sockets';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createEngine } from './core/index.js';
import { createConfiguredWhoisProvider } from './core/providers/whois.js';
import { createMcpTools } from './mcp/tools.js';
import { createWorkersWhoisQuery } from './runtime/worker-whois.js';
import { createWorkerLookupCache, type CacheBudget } from './worker-cache.js';

interface RateLimit {
  limit(input: { key: string }): Promise<{ success: boolean }>;
}
interface Env {
  CLIENT_LIMIT: RateLimit;
  GLOBAL_LIMIT: RateLimit;
}

const requestBudget = new AsyncLocalStorage<CacheBudget>();
const whois = createConfiguredWhoisProvider(createWorkersWhoisQuery((address, options) => {
  const budget = requestBudget.getStore();
  if (budget && --budget.remaining < 0) throw new Error('Subrequest budget exhausted');
  return connect(address, options);
}));
const engine = createEngine({
  whois,
  cache: createWorkerLookupCache(() => requestBudget.getStore(), () => (caches as CacheStorage & { default: Cache }).default),
  fetch: (input, init) => {
    const budget = requestBudget.getStore();
    if (budget && --budget.remaining < 0) throw new Error('Subrequest budget exhausted');
    return fetch(input, init);
  },
});
const mcp = createMcpHandler(() => createMcpTools(engine), {
  legacy: 'stateless', maxRequestBodySize: 16 * 1024,
  maxSubscriptions: 0, keepAliveMs: 0,
});
let active = 0;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return request.method === 'GET'
        ? Response.json({ status: 'ok', service: 'opennames' })
        : new Response(null, { status: 405 });
    }
    if (url.pathname !== '/mcp' || url.search) return new Response(null, { status: 404 });
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return new Response(null, { status: 403 });
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    if (Number(request.headers.get('content-length')) > 16 * 1024) return new Response(null, { status: 413 });
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const [client, global] = await Promise.all([
      env.CLIENT_LIMIT.limit({ key: ip }), env.GLOBAL_LIMIT.limit({ key: 'all' }),
    ]);
    if (!client.success || !global.success) {
      return new Response(null, { status: 429, headers: { 'Retry-After': '60' } });
    }
    if (active >= 12) return new Response(null, { status: 503, headers: { 'Retry-After': '2' } });
    active++;
    try {
      const body = await request.arrayBuffer();
      if (body.byteLength > 16 * 1024) return new Response(null, { status: 413 });
      if (new TextDecoder().decode(body).trimStart().startsWith('[')) {
        return Response.json({ jsonrpc: '2.0', id: null,
          error: { code: -32600, message: 'Send one MCP message per request' } }, { status: 400 });
      }
      const mcpRequest = new Request(request.url, {
        method: 'POST', headers: request.headers, body, signal: null,
      });
      return await requestBudget.run({ remaining: 48, cacheEntries: 8, origin: url.origin }, () => mcp.fetch(mcpRequest));
    } catch (error) {
      console.error(JSON.stringify({ event: 'mcp_request_failure',
        errorType: error instanceof Error ? error.name : 'UnknownError' }));
      return new Response(null, { status: 500 });
    } finally {
      active--;
    }
  },
};
