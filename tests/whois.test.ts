import { createServer, type Socket } from 'node:net';
import { expect, it, vi } from 'vitest';
import { createIeWhoisProvider } from '../src/core/providers/whois.js';
import { createNodeWhoisQuery } from '../src/runtime/node-whois.js';

const host = 'whois.weare.ie';
const domain = 'example.ie';
const sourceUrl = 'whois://whois.weare.ie:43/example.ie';

it('reads the matching .ie record and ignores unrelated fields', async () => {
  const query = vi.fn(async () => [
    'Domain Name: EXAMPLE.IE', 'Registrar: Example Registrar', 'Creation Date: 2020-01-02T00:00:00Z',
    'Registry Expiry Date: 2027-01-02T00:00:00Z', 'Name Server: NS1.EXAMPLE.IE',
    'Name Server: ns1.example.ie.', 'Name Server: ns2.example.ie', 'Registrant Name: Do not return this',
  ].join('\r\n'));
  const provider = createIeWhoisProvider(query);
  expect(provider.extensions()).toEqual(['ie']);
  expect(provider.supports('ie')).toBe(true);
  await expect(provider.lookup(domain)).resolves.toEqual({ sourceUrl, status: 'registered', data: {
    registrar: 'Example Registrar', createdAt: '2020-01-02T00:00:00.000Z',
    expiresAt: '2027-01-02T00:00:00.000Z', nameservers: ['ns1.example.ie', 'ns2.example.ie'],
  } });
  expect(query).toHaveBeenCalledWith(host, domain);
});

it.each([
  ['Not found: example.ie', 'not_found'],
  ['Not found: other.ie', 'unknown'],
  ['Connection quota exceeded', 'unknown'],
  ['Domain Name: other.ie', 'unknown'],
  ['Domain Name: example.ie\nNot found: example.ie', 'unknown'],
])('reads .ie reply %j as %s', async (text, status) => {
  const provider = createIeWhoisProvider(async () => text);
  await expect(provider.lookup(domain)).resolves.toMatchObject({ sourceUrl, status, data: null });
});

it('keeps optional redacted or malformed fields empty', async () => {
  const provider = createIeWhoisProvider(async () => 'Domain Name: example.ie\nCreation Date: 2026-02-30T00:00:00Z');
  await expect(provider.lookup(domain)).resolves.toMatchObject({ status: 'registered', data: {
    registrar: null, createdAt: null, expiresAt: null, nameservers: null,
  } });
});

it('does not contact a registry for another extension or extra protocol lines', async () => {
  const query = vi.fn(async () => '');
  const provider = createIeWhoisProvider(query);
  await expect(provider.lookup('example.com')).resolves.toMatchObject({ status: 'unknown', sourceUrl: null });
  await expect(provider.lookup('example.ie\r\nother.ie')).resolves.toMatchObject({ status: 'unknown', sourceUrl: null });
  expect(query).not.toHaveBeenCalled();
});

async function withServer(handle: (socket: Socket) => void, test: (port: number) => Promise<void>) {
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => {});
    socket.on('close', () => sockets.delete(socket));
    handle(socket);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing test server port');
    await test(address.port);
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

it('sends one CRLF-terminated request and reads the complete TCP reply', async () => {
  let received = '';
  await withServer((socket) => socket.on('data', (chunk) => {
    received += chunk.toString();
    if (received.endsWith('\r\n')) {
      socket.write('Domain Name: ');
      socket.end('example.ie\r\n');
    }
  }), async (port) => {
    await expect(createNodeWhoisQuery({ port })('127.0.0.1', domain)).resolves.toBe('Domain Name: example.ie\r\n');
    expect(received).toBe('example.ie\r\n');
  });
});

it('aborts a stalled socket and discards even a plausible partial record', async () => {
  await withServer((socket) => socket.once('data', () => socket.write('Domain Name: example.ie\r\n')), async (port) => {
    const provider = createIeWhoisProvider((_host, name) => createNodeWhoisQuery({ port, timeoutMs: 100 })('127.0.0.1', name));
    await expect(provider.lookup(domain)).resolves.toMatchObject({ status: 'unknown', data: null, sourceUrl });
  });
});

it('rejects oversized replies and unsafe domain strings', async () => {
  await withServer((socket) => socket.once('data', () => socket.end('x'.repeat(100))), async (port) => {
    const query = createNodeWhoisQuery({ port, maxBytes: 20 });
    await expect(query('127.0.0.1', domain)).rejects.toThrow(/too large/i);
    await expect(query('127.0.0.1', 'example.ie\r\nother.ie')).rejects.toThrow(/domain/i);
  });
});
