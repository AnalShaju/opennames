import { expect, it, vi } from 'vitest';
import { createEngine } from '../src/core/index.js';
import { IANA_DNS_URL } from '../src/core/providers/iana.js';
import { createIeWhoisProvider } from '../src/core/providers/whois.js';

it('lists sorted, unique extensions and reuses the directory for domain lookups', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json({ services: [
      [['NET', 'com'], ['https://registry.example/']],
      [['org', 'COM'], ['https://other.example/']],
    ] }))
    .mockResolvedValueOnce(Response.json({ objectClassName: 'domain', ldhName: 'example.com' }));
  const engine = createEngine({ fetch, now: () => 0 });

  await expect(engine.supportedTlds()).resolves.toEqual({
    tlds: ['com', 'net', 'org'].map((tld) => ({ tld, method: 'rdap' })),
    sourceUrls: [IANA_DNS_URL], checkedAt: '1970-01-01T00:00:00.000Z',
  });
  await expect(engine.domainLookup('example.com')).resolves.toMatchObject({ status: 'registered' });
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([IANA_DNS_URL, 'https://registry.example/domain/example.com']);
});

it.each([false, true])('lists configured WHOIS coverage, preferring RDAP when available (%s)', async (hasRdap) => {
  const names = hasRdap ? ['org', 'ie', 'com'] : ['org', 'com'];
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ services: [[names, ['https://registry.example/']]] }));
  const whois = createIeWhoisProvider(vi.fn());
  await expect(createEngine({ fetch, whois }).supportedTlds()).resolves.toMatchObject({ tlds: [
    { tld: 'com', method: 'rdap' }, { tld: 'ie', method: hasRdap ? 'rdap' : 'whois' }, { tld: 'org', method: 'rdap' },
  ] });
});

it('keeps verified WHOIS coverage in an explicitly incomplete list if IANA fails', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status: 503 }));
  const whois = createIeWhoisProvider(vi.fn());
  await expect(createEngine({ fetch, whois }).supportedTlds()).resolves.toMatchObject({
    status: 'unknown', tlds: [{ tld: 'ie', method: 'whois' }],
  });
});

it.each([500, 429])('marks a failed directory load (%s) as incomplete', async (status) => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status, headers: { 'Retry-After': '60' } }));
  const result = await createEngine({ fetch }).supportedTlds();
  expect(result).toMatchObject({ status: status === 429 ? 'rate_limited' : 'unknown', tlds: [], sourceUrls: [IANA_DNS_URL], reason: expect.any(String) });
  if (status === 429) expect(result).toHaveProperty('retryAfterSeconds', 60);
});
