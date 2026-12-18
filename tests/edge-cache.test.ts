import { expect, it, vi } from 'vitest';
import { createEngine } from '../src/core/index.js';
import { withLookupCache, type LookupCache } from '../src/core/lookup-cache.js';
import { normalizeDomain, normalizeNpmName, normalizePyPiName } from '../src/core/validation.js';
import type { LookupResult } from '../src/core/types.js';
import { IANA_DNS_URL } from '../src/core/providers/iana.js';

function fakeCache(now: () => number) {
  const entries = new Map<string, { response: Response; expires: number }>();
  const read = vi.fn(async (key: string) => {
    const entry = entries.get(key);
    return entry && entry.expires > now() ? entry.response.clone() : null;
  });
  const write = vi.fn(async (key: string, response: Response) => {
    const seconds = Number(/max-age=(\d+)/.exec(response.headers.get('cache-control') ?? '')?.[1]);
    entries.set(key, { response: response.clone(), expires: now() + seconds * 1_000 });
  });
  return { read, write, entries };
}

it.each([
  ['domain', normalizeDomain, ' EXAMPLE.COM ', 'example.com', 'registered', 900],
  ['npm', normalizeNpmName, ' @Scope/Package ', '@scope/package', 'exists', 300],
  ['pypi', normalizePyPiName, ' Friendly.__Bard ', 'friendly-bard', 'exists', 300],
] as const)('caches a confirmed %s lookup with its normalized key and original timestamp',
  async (registry, normalize, input, normalized, status, ttl) => {
    let time = 0;
    const cache = fakeCache(() => time);
    const live = vi.fn(async (name: string): Promise<LookupResult<{ name: string }>> => ({
      input: name, normalizedName: normalized, status,
      data: { name: normalized, ...(registry === 'domain' ? { lookupMethod: 'rdap', sourceUrl: 'https://registry.example/source' } : {}) },
      checkedAt: new Date(time).toISOString(), sourceUrls: ['https://registry.example/source'],
    }));
    const lookup = withLookupCache(registry, normalize, live, cache, () => time);
    const first = await lookup(input);
    expect(first).toMatchObject({ input, normalizedName: normalized, status, checkedAt: new Date(0).toISOString() });
    expect(cache.write.mock.calls[0][0]).toBe(`v3/${registry}/${encodeURIComponent(normalized)}`);
    expect(cache.write.mock.calls[0][1].headers.get('cache-control')).toBe(`public, max-age=${ttl}`);
    time = 61_000;
    await expect(lookup(normalized)).resolves.toMatchObject({
      input: normalized, normalizedName: normalized, checkedAt: first.checkedAt, sourceUrls: first.sourceUrls,
      ...(registry === 'domain' ? { data: { lookupMethod: 'rdap', sourceUrl: 'https://registry.example/source' } } : {}),
    });
    expect(live).toHaveBeenCalledTimes(1);
    time = ttl * 1_000;
    await lookup(normalized);
    expect(live).toHaveBeenCalledTimes(2);
  });

it.each(['domain', 'npm', 'pypi'] as const)('caches a confirmed %s miss for only 60 seconds', async (registry) => {
  let time = 0;
  const cache = fakeCache(() => time);
  const live = vi.fn(async (input: string): Promise<LookupResult<never>> => ({
    input, normalizedName: 'missing', status: 'not_found', data: null, reason: 'confirmed missing',
    checkedAt: new Date(time).toISOString(), sourceUrls: [],
  }));
  const lookup = withLookupCache(registry, (name) => name.trim().toLowerCase(), live, cache, () => time);
  await lookup(' MISSING ');
  expect(cache.write.mock.calls[0][1].headers.get('cache-control')).toBe('public, max-age=60');
  time = 59_000;
  await lookup('missing');
  expect(live).toHaveBeenCalledTimes(1);
  time = 60_000;
  await lookup('missing');
  expect(live).toHaveBeenCalledTimes(2);
});

it.each(['unknown', 'rate_limited', 'invalid', 'unsupported'] as const)(
  'never writes %s results to the edge cache', async (status) => {
    const cache = fakeCache(() => 0);
    const live = vi.fn(async (input: string): Promise<LookupResult<never>> => ({
      input, normalizedName: 'name', status, data: null, reason: status,
      checkedAt: new Date(0).toISOString(), sourceUrls: [],
    }));
    const lookup = withLookupCache('domain', (name) => name, live, cache, () => 0);
    await lookup('name');
    expect(cache.write).not.toHaveBeenCalled();
  },
);

it('skips the cache for invalid names and falls back to live lookup on cache errors', async () => {
  const cache: LookupCache = { read: vi.fn().mockRejectedValue(new Error('cache unavailable')),
    write: vi.fn().mockRejectedValue(new Error('cache unavailable')) };
  const live = vi.fn(async (input: string): Promise<LookupResult<never>> => ({
    input, normalizedName: null, status: 'invalid', data: null, reason: 'bad name',
    checkedAt: new Date(0).toISOString(), sourceUrls: [],
  }));
  const lookup = withLookupCache('npm', normalizeNpmName, live, cache, () => 0);
  await expect(lookup('bad name')).resolves.toMatchObject({ status: 'invalid' });
  expect(cache.read).not.toHaveBeenCalled();
  await expect(lookup('valid')).resolves.toMatchObject({ status: 'invalid' });
  expect(live).toHaveBeenCalledTimes(2);
});

it('returns the live result if a cache write fails', async () => {
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const cache: LookupCache = { read: vi.fn(async () => null), write: vi.fn(async () => { throw new Error('secret cache error'); }) };
    const live = vi.fn(async (input: string): Promise<LookupResult<{ name: string }>> => ({
      input, normalizedName: 'package', status: 'exists', data: { name: 'package' },
      checkedAt: new Date(0).toISOString(), sourceUrls: [],
    }));
    const lookup = withLookupCache('npm', normalizeNpmName, live, cache, () => 0);
    await expect(lookup('Package')).resolves.toMatchObject({ input: 'Package', status: 'exists' });
    expect(log.mock.calls[0][0]).toContain('"operation":"write"');
    expect(log.mock.calls[0][0]).not.toContain('secret cache error');
  } finally { log.mockRestore(); }
});

it('returns a successful live lookup if a cache read fails', async () => {
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const cache: LookupCache = { read: vi.fn(async () => { throw new Error('cache offline'); }),
      write: vi.fn(async () => {}) };
    const live = vi.fn(async (input: string): Promise<LookupResult<{ name: string }>> => ({
      input, normalizedName: 'package', status: 'exists', data: { name: 'package' },
      checkedAt: new Date(0).toISOString(), sourceUrls: [],
    }));
    await expect(withLookupCache('npm', normalizeNpmName, live, cache, () => 0)('Package'))
      .resolves.toMatchObject({ status: 'exists', data: { name: 'package' } });
    expect(cache.write).not.toHaveBeenCalled();
    expect(log.mock.calls[0][0]).not.toContain('cache offline');
  } finally { log.mockRestore(); }
});

it('keeps a registry Retry-After response live and uncached', async () => {
  const cache = fakeCache(() => 0);
  const live = vi.fn(async (input: string): Promise<LookupResult<never>> => ({
    input, normalizedName: 'package', status: 'rate_limited', data: null, reason: 'rate limited',
    retryAfterSeconds: 30, checkedAt: new Date(0).toISOString(), sourceUrls: [],
  }));
  const lookup = withLookupCache('npm', normalizeNpmName, live, cache, () => 0);
  await expect(lookup('Package')).resolves.toMatchObject({ status: 'rate_limited', retryAfterSeconds: 30 });
  expect(cache.write).not.toHaveBeenCalled();
});

it('treats invalid cached data as a miss and refreshes it from the live registry', async () => {
  const cache: LookupCache = { read: vi.fn(async () => Response.json({ status: 'exists', checkedAt: 'invalid' })),
    write: vi.fn(async () => {}) };
  const live = vi.fn(async (input: string): Promise<LookupResult<{ name: string }>> => ({
    input, normalizedName: 'package', status: 'exists', data: { name: 'package' },
    checkedAt: new Date(0).toISOString(), sourceUrls: [],
  }));
  const lookup = withLookupCache('npm', normalizeNpmName, live, cache, () => 0);
  await expect(lookup('Package')).resolves.toMatchObject({ status: 'exists', data: { name: 'package' } });
  expect(live).toHaveBeenCalledTimes(1);
  expect(cache.write).toHaveBeenCalledTimes(1);
});

it('uses the same edge cache in direct lookups and name_check without changing MCP results', async () => {
  const cache = fakeCache(Date.now);
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
    if (url === IANA_DNS_URL) return Response.json({ services: [[['com'], ['https://rdap.example/']]] });
    if (url === 'https://rdap.example/domain/example.com') return Response.json({ objectClassName: 'domain', ldhName: 'example.com' });
    if (url === 'https://registry.npmjs.org/example') return Response.json({ name: 'example' });
    if (url === 'https://pypi.org/pypi/example/json') return Response.json({ info: { name: 'example' } });
    throw new Error(`Unexpected URL ${url}`);
  });
  const engine = createEngine({ fetch, cache });
  await engine.domainLookup('example.com');
  await engine.npmLookup('EXAMPLE');
  await engine.pypiLookup('Example');
  await expect(engine.nameCheck({ name: 'example', tlds: ['com'] })).resolves.toMatchObject({
    domains: [{ status: 'registered' }], npm: { status: 'exists' }, pypi: { status: 'exists' },
  });
  expect(cache.write).toHaveBeenCalledTimes(3);
  expect(fetch.mock.calls.filter(([url]) => url !== IANA_DNS_URL)).toHaveLength(3);
});

it('shares the five outgoing-operation slots across cache and registry calls', async () => {
  let active = 0;
  let peak = 0;
  const operation = async () => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 10));
    active--;
  };
  const cache: LookupCache = {
    read: async () => { await operation(); return null; },
    write: async () => { await operation(); },
  };
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
    await operation();
    if (url === IANA_DNS_URL) return Response.json({ services: [[['com'], ['https://rdap.example/']]] });
    return Response.json({ objectClassName: 'domain', ldhName: String(url).split('/').at(-1) });
  });
  const results = await createEngine({ fetch, cache }).domainBulk({
    domains: Array.from({ length: 10 }, (_, index) => `site${index}.com`),
  });
  expect(results).toMatchObject({ results: Array.from({ length: 10 }, () => ({ status: 'registered' })) });
  expect(peak).toBeLessThanOrEqual(5);
});
