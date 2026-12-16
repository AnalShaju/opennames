import { createServer, type IncomingMessage } from 'node:http';
import { isIP } from 'node:net';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler } from '@modelcontextprotocol/server';
import type { createEngine } from '../core/index.js';
import { createMcpTools } from './tools.js';

interface ServerOptions {
  endpoint: URL;
  proxyIp?: string;
  perMinute?: number;
  maxActive?: number;
  now?: () => number;
}

function clientAddress(request: IncomingMessage, proxyIp?: string) {
  const peer = request.socket.remoteAddress;
  if (!proxyIp) return peer;
  // Only the designated proxy may replace the source address. It must overwrite this header.
  const ip = request.headers['x-real-ip'];
  return peer === proxyIp && typeof ip === 'string' && isIP(ip) ? ip : undefined;
}

export function createMcpServer(engine: ReturnType<typeof createEngine>, options: ServerOptions) {
  const { endpoint, proxyIp, perMinute = 60, maxActive = 12, now = Date.now } = options;
  const handler = createMcpHandler(() => createMcpTools(engine), {
    legacy: 'stateless', maxSubscriptions: 0, keepAliveMs: 0,
  });
  const handleRequest = toNodeHandler({
    async fetch(request, context) {
      // The adapter has bounded the body. Keep one RPC per quota unit, including for older clients.
      if (request.method === 'POST' && (await request.clone().text()).trimStart().startsWith('[')) {
        return Response.json({ jsonrpc: '2.0', id: null,
          error: { code: -32600, message: 'Send one MCP message per request' } }, { status: 400 });
      }
      // Registry work runs to its own deadline. Keep its slot until it finishes even if the peer leaves.
      return handler.fetch(new Request(request, { signal: null }), context);
    },
  }, { maxRequestBodySize: 16 * 1024 });
  const counts = new Map<string, number>();
  let resetAt = now() + 60_000;
  let total = 0;
  let active = 0;

  const server = createServer({
    maxHeaderSize: 16 * 1024, headersTimeout: 10_000, requestTimeout: 15_000,
    connectionsCheckingInterval: 1_000, keepAliveTimeout: 5_000,
  }, (request, response) => {
    const { host, origin } = request.headers;
    const ip = clientAddress(request, proxyIp);
    if (!ip || host?.toLowerCase() !== endpoint.host || (origin !== undefined && origin !== endpoint.origin)) {
      response.writeHead(403).end();
      return;
    }
    if (request.url?.split('?')[0] !== endpoint.pathname) {
      response.writeHead(404).end();
      return;
    }

    // A process-wide ceiling also bounds the number of addresses stored per window.
    const time = now();
    if (time >= resetAt) {
      counts.clear();
      total = 0;
      resetAt = time + 60_000;
    }
    const count = counts.get(ip) ?? 0;
    if (count >= perMinute || total >= 600) {
      response.writeHead(429, { 'Retry-After': Math.ceil((resetAt - time) / 1000) }).end();
      return;
    }
    counts.set(ip, count + 1);
    total++;
    if (active >= maxActive) {
      response.writeHead(503, { 'Retry-After': 2 }).end();
      return;
    }

    active++;
    void handleRequest(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    }).finally(() => { active--; });
  });
  server.maxConnections = 128;
  server.setTimeout(60_000);
  server.once('close', () => {
    void handler.close().catch((error: unknown) => console.error('MCP shutdown failed', error));
  });
  return server;
}
