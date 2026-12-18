import { expect, it, vi } from 'vitest';
import { createConfiguredWhoisProvider } from '../src/core/providers/whois.js';
import { createWorkersWhoisQuery } from '../src/runtime/worker-whois.js';
import { createEngine } from '../src/core/index.js';
import { IANA_DNS_URL } from '../src/core/providers/iana.js';

const ioRecord = [
  'Domain Name: EXAMPLE.IO', 'Registrar: Example Registrar', 'Creation Date: 2020-01-02T00:00:00Z',
  'Registry Expiry Date: 2027-01-02T00:00:00Z', 'Name Server: NS1.EXAMPLE.IO',
].join('\r\n');

it('parses a matching .io record and exposes its WHOIS method and source', async () => {
  const query = vi.fn(async () => ioRecord);
  const provider = createConfiguredWhoisProvider(query, () => 0);
  expect(provider.extensions()).toEqual(['io']);
  expect(provider.supports('io')).toBe(true);
  expect(provider.supports('co')).toBe(false);
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ services: [[['com'], ['https://rdap.example/']]] }));
  await expect(createEngine({ fetch, whois: provider, now: () => Date.parse('2026-01-02T00:00:00Z') })
    .domainLookup(' Example.IO ')).resolves.toMatchObject({
    status: 'registered', sourceUrls: [IANA_DNS_URL, 'whois://whois.nic.io:43/example.io'],
    data: { lookupMethod: 'whois', sourceUrl: 'whois://whois.nic.io:43/example.io',
      registrar: 'Example Registrar', createdAt: '2020-01-02T00:00:00.000Z',
      nameservers: ['ns1.example.io'] },
  });
  expect(query).toHaveBeenCalledWith('whois.nic.io', 'example.io');
});

it.each([
  ['Domain not found.', 'not_found'],
  ['---Domain not found', 'not_found'],
  ['Domain not found.\nDomain Name: other.io', 'unknown'],
  ['Domain Name: other.io', 'unknown'],
  ['Too many queries', 'rate_limited'],
  ['Too many queries\nDomain not found.', 'rate_limited'],
  ['Access denied', 'unknown'],
  ['', 'unknown'],
] as const)('classifies .io WHOIS reply %j as %s', async (text, status) => {
  const provider = createConfiguredWhoisProvider(async () => text, () => 0);
  await expect(provider.lookup('example.io')).resolves.toMatchObject({ status, sourceUrl: 'whois://whois.nic.io:43/example.io' });
});

it('throttles .io WHOIS requests locally and never queries the disabled .co host', async () => {
  let now = 0;
  const query = vi.fn(async () => ioRecord);
  const provider = createConfiguredWhoisProvider(query, () => now);
  await expect(provider.lookup('example.io')).resolves.toMatchObject({ status: 'registered' });
  await expect(provider.lookup('another.io')).resolves.toMatchObject({ status: 'rate_limited', retryAfterSeconds: 5, sourceUrl: null });
  await expect(provider.lookup('example.co')).resolves.toMatchObject({ status: 'unknown', sourceUrl: null });
  expect(query).toHaveBeenCalledTimes(1);
  now = 5_000;
  await provider.lookup('another.io');
  expect(query).toHaveBeenCalledTimes(2);
});

it('keeps RDAP primary and lists only active WHOIS coverage', async () => {
  const query = vi.fn(async () => ioRecord);
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) => url === IANA_DNS_URL
    ? Response.json({ services: [[['io'], ['https://rdap.example/']]] })
    : Response.json({ objectClassName: 'domain', ldhName: 'example.io' }));
  const engine = createEngine({ fetch, whois: createConfiguredWhoisProvider(query) });
  await expect(engine.domainLookup('example.io')).resolves.toMatchObject({
    status: 'registered', data: { lookupMethod: 'rdap', sourceUrl: 'https://rdap.example/domain/example.io' },
  });
  expect(query).not.toHaveBeenCalled();
  await expect(engine.supportedTlds()).resolves.toMatchObject({ tlds: [{ tld: 'io', method: 'rdap' }] });
});

it('does not expose or query the disabled .co WHOIS server', async () => {
  const query = vi.fn(async () => 'Domain Name: example.co');
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ services: [[['com'], ['https://rdap.example/']]] }));
  const engine = createEngine({ fetch, whois: createConfiguredWhoisProvider(query) });
  await expect(engine.domainLookup('example.co')).resolves.toMatchObject({ status: 'unsupported' });
  await expect(engine.supportedTlds()).resolves.toMatchObject({ tlds: [
    { tld: 'com', method: 'rdap' }, { tld: 'io', method: 'whois' },
  ] });
  expect(query).not.toHaveBeenCalled();
});

it('reuses a confirmed .io WHOIS result from the edge cache with its original timestamp', async () => {
  let now = Date.parse('2026-12-19T00:00:00Z');
  let stored: Response | undefined;
  const cache = { read: vi.fn(async () => stored?.clone() ?? null),
    write: vi.fn(async (_key: string, response: Response) => { stored = response.clone(); }) };
  const query = vi.fn(async () => ioRecord);
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ services: [[['com'], ['https://rdap.example/']]] }));
  const engine = createEngine({ fetch, cache, whois: createConfiguredWhoisProvider(query, () => now), now: () => now });
  const first = await engine.domainLookup('example.io');
  now += 61_000;
  await expect(engine.domainLookup(' EXAMPLE.IO ')).resolves.toMatchObject({
    input: ' EXAMPLE.IO ', checkedAt: first.checkedAt,
    data: { lookupMethod: 'whois', sourceUrl: 'whois://whois.nic.io:43/example.io' },
  });
  expect(query).toHaveBeenCalledTimes(1);
  expect(cache.write).toHaveBeenCalledTimes(1);
});

it('sends one WHOIS query over port 43 and closes the socket', async () => {
  const written: Uint8Array[] = [];
  const close = vi.fn(async () => {});
  const connect = vi.fn(() => ({ opened: Promise.resolve({}),
    readable: new ReadableStream<Uint8Array>({ start(stream) { stream.enqueue(new TextEncoder().encode(ioRecord)); stream.close(); } }),
    writable: new WritableStream<Uint8Array>({ write(chunk) { written.push(chunk); } }), close }));
  await expect(createWorkersWhoisQuery(connect)('whois.nic.io', 'example.io')).resolves.toBe(ioRecord);
  expect(connect).toHaveBeenCalledWith({ hostname: 'whois.nic.io', port: 43 }, { allowHalfOpen: true });
  expect(new TextDecoder().decode(written[0])).toBe('example.io\r\n');
  expect(close).toHaveBeenCalledOnce();
});

it('closes stalled and oversized WHOIS sockets without using partial records', async () => {
  const close = vi.fn(async () => {});
  const connect = vi.fn(() => ({ opened: Promise.resolve({}),
    readable: new ReadableStream<Uint8Array>({ start(stream) { stream.enqueue(new TextEncoder().encode(ioRecord)); } }),
    writable: new WritableStream<Uint8Array>(), close }));
  await expect(createWorkersWhoisQuery(connect, { timeoutMs: 20 })('whois.nic.io', 'example.io'))
    .rejects.toThrow(/timed out/i);
  expect(close).toHaveBeenCalledOnce();
  await expect(createWorkersWhoisQuery(connect, { maxBytes: 10 })('whois.nic.io', 'example.io'))
    .rejects.toThrow(/too large/i);
  expect(close).toHaveBeenCalledTimes(2);
});

it('rejects unsafe domain strings before opening a socket', async () => {
  const connect = vi.fn();
  await expect(createWorkersWhoisQuery(connect)('whois.nic.io', 'example.io\r\nother.io'))
    .rejects.toThrow(/normalized ASCII domain/i);
  expect(connect).not.toHaveBeenCalled();
});
