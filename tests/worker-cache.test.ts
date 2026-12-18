import { expect, it, vi } from 'vitest';
import { createWorkerLookupCache } from '../src/worker-cache.js';
import { createEngine } from '../src/core/index.js';
import { IANA_DNS_URL } from '../src/core/providers/iana.js';

it('uses the request origin and caps cache operations for a full bulk request', async () => {
  const budget = { origin: 'https://opennames.example', remaining: 48, cacheEntries: 8 };
  const storage = { match: vi.fn(async (_request: Request) => undefined),
    put: vi.fn(async (_request: Request, _response: Response) => {}) };
  const cache = createWorkerLookupCache(() => budget, () => storage);
  for (let index = 0; index < 25; index++) {
    const key = `v1/domain/name${index}.com`;
    const hit = await cache.read(key);
    if (hit !== undefined) await cache.write(key, Response.json({ ok: true }));
  }
  expect(storage.match).toHaveBeenCalledTimes(8);
  expect(storage.put).toHaveBeenCalledTimes(8);
  expect((storage.match.mock.calls[0][0] as Request).url).toBe('https://opennames.example/__opennames_cache/v1/domain/name0.com');
  expect(budget.remaining).toBe(32);
  expect(budget.cacheEntries).toBe(0);
});

it('skips cache operations outside an MCP request or after its subrequest budget is spent', async () => {
  const storage = { match: vi.fn(async (_request: Request) => undefined),
    put: vi.fn(async (_request: Request, _response: Response) => {}) };
  const budget = { origin: 'https://opennames.example', remaining: 0, cacheEntries: 8 };
  const getBudget = vi.fn(() => undefined as typeof budget | undefined);
  const cache = createWorkerLookupCache(getBudget, () => storage);
  await expect(cache.read('v1/npm/name')).resolves.toBeUndefined();
  getBudget.mockReturnValue(budget);
  await expect(cache.read('v1/npm/name')).resolves.toBeUndefined();
  await cache.write('v1/npm/name', Response.json({ ok: true }));
  expect(storage.match).not.toHaveBeenCalled();
  expect(storage.put).not.toHaveBeenCalled();
});

it('returns all 25 cold bulk results within the shared Free plan subrequest budget', async () => {
  const budget = { origin: 'https://opennames.example', remaining: 48, cacheEntries: 8 };
  const storage = { match: vi.fn(async (_request: Request) => undefined),
    put: vi.fn(async (_request: Request, _response: Response) => {}) };
  const cache = createWorkerLookupCache(() => budget, () => storage);
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
    if (--budget.remaining < 0) throw new Error('Subrequest budget exhausted');
    if (url === IANA_DNS_URL) return Response.json({ services: [[['com'], ['https://rdap.example/']]] });
    return Response.json({ objectClassName: 'domain', ldhName: String(url).split('/').at(-1) });
  });
  await expect(createEngine({ fetch, cache }).domainBulk({
    domains: Array.from({ length: 25 }, (_, index) => `site${index}.com`),
  })).resolves.toMatchObject({ results: Array.from({ length: 25 }, () => ({ status: 'registered' })) });
  expect(fetch).toHaveBeenCalledTimes(26);
  expect(storage.match).toHaveBeenCalledTimes(8);
  expect(storage.put).toHaveBeenCalledTimes(8);
  expect(budget.remaining).toBe(6);
});
