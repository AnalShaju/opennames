import { describe, expect, it, vi } from 'vitest';
import { createHttpContext } from '../src/core/http.js';
import { createIanaProvider, findRdapBase, IANA_DNS_URL } from '../src/core/providers/iana.js';

const directoryFixture = {
  services: [
    [['example', 'test'], ['http://registry.example/legacy/', 'https://registry.example/rdap/v1', 'https://other.example/']],
    [['SERVICE.Example'], ['https://specific.example/rdap/']],
    [['legacy'], ['http://legacy.example/rdap/']],
  ],
};

function providerFor(response: Response) {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(response);
  return createIanaProvider(createHttpContext({ fetch }));
}

describe('IANA bootstrap directory', () => {
  it('chooses the longest complete suffix and preserves the first HTTPS base path', async () => {
    const loaded = await providerFor(Response.json(directoryFixture)).load();
    expect(loaded.status).toBe('loaded');
    if (loaded.status !== 'loaded') throw new Error(loaded.reason);

    expect(findRdapBase(loaded.directory, 'Alice.Service.Example.')).toBe('https://specific.example/rdap/');
    expect(findRdapBase(loaded.directory, 'alice.notservice.example')).toBe('https://registry.example/rdap/v1/');
    expect(findRdapBase(loaded.directory, 'alice.test')).toBe('https://registry.example/rdap/v1/');
    expect(findRdapBase(loaded.directory, 'alice.legacy')).toBe('http://legacy.example/rdap/');
    expect(findRdapBase(loaded.directory, 'example.unlisted')).toBeNull();
  });

  it('treats repeated suffix rows as equivalent and selects HTTPS across them', async () => {
    const loaded = await providerFor(Response.json({ services: [
      [['example'], ['http://registry.example/']],
      [['EXAMPLE'], ['https://registry.example/rdap/']],
    ] })).load();
    expect(loaded.status).toBe('loaded');
    if (loaded.status !== 'loaded') throw new Error(loaded.reason);

    expect(findRdapBase(loaded.directory, 'a.example')).toBe('https://registry.example/rdap/');
  });

  it.each([
    {},
    { services: [] },
    { services: [[['example'], []]] },
    { services: [[['bad..example'], ['https://registry.example/']]] },
    { services: [[['example'], ['ftp://registry.example/']]] },
    { services: [[['example'], ['https://user:login@registry.example/']]] },
    { services: [[['example'], ['https://registry.example/?other=1']]] },
  ])('treats a malformed directory as unknown (%j)', async (body) => {
    await expect(providerFor(Response.json(body)).load()).resolves.toMatchObject({
      status: 'unknown', sourceUrl: IANA_DNS_URL,
    });
  });

  it('reports unknown when the directory response is not JSON', async () => {
    await expect(providerFor(new Response('<html>error</html>')).load()).resolves.toMatchObject({
      status: 'unknown', sourceUrl: IANA_DNS_URL,
    });
  });

  it('shares one download and refreshes the directory after an hour', async () => {
    let now = Date.parse('2026-12-14T12:00:00Z');
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(directoryFixture));
    const provider = createIanaProvider(createHttpContext({ fetch, now: () => now }));
    const [first, same] = await Promise.all([provider.load(), provider.load()]);

    expect(first).toMatchObject({ status: 'loaded', sourceUrl: IANA_DNS_URL, checkedAt: '2026-12-14T12:00:00.000Z' });
    expect(same).toBe(first);
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(IANA_DNS_URL, expect.objectContaining({ signal: expect.any(AbortSignal) }));
    now += 3_599_999;
    await expect(provider.load()).resolves.toBe(first);
    now += 1;
    await expect(provider.load()).resolves.toMatchObject({ status: 'loaded', checkedAt: '2026-12-14T13:00:00.000Z' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('does not serve an expired directory or cache its failed refresh', async () => {
    let now = 0;
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json(directoryFixture))
      .mockResolvedValueOnce(Response.json(directoryFixture, { status: 503 }))
      .mockResolvedValueOnce(Response.json(directoryFixture, { status: 503 }))
      .mockResolvedValueOnce(Response.json(directoryFixture));
    const provider = createIanaProvider(createHttpContext({ fetch, now: () => now }));

    await expect(provider.load()).resolves.toMatchObject({ status: 'loaded' });
    now += 3_600_000;
    await expect(provider.load()).resolves.toMatchObject({ status: 'unknown', sourceUrl: IANA_DNS_URL });
    await expect(provider.load()).resolves.toMatchObject({ status: 'loaded' });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('keeps rate limits distinct from an unreadable or absent directory', async () => {
    const response = new Response(null, { status: 429, headers: { 'Retry-After': '120' } });
    await expect(providerFor(response).load()).resolves.toMatchObject({
      status: 'rate_limited', retryAfterSeconds: 120, sourceUrl: IANA_DNS_URL,
    });
  });
});
