import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEngine } from '../src/core/index.js';
import { IANA_DNS_URL } from '../src/core/providers/iana.js';
import { createIeWhoisProvider } from '../src/core/providers/whois.js';

const now = Date.parse('2026-12-15T00:00:00Z');
const query = 'https://registry.example/rdap/domain/example.com';
const target = 'https://second.example/domain/example.com';
const directory = { services: [[['com'], ['https://registry.example/rdap/']], [['net'], ['https://second.example/']]] };
const domain = { objectClassName: 'domain', ldhName: 'EXAMPLE.COM' };

function withRegistry(reply: Response) {
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json(directory))
    .mockResolvedValueOnce(reply);
  return { fetch, engine: createEngine({ fetch, now: () => now }) };
}

afterEach(() => vi.useRealTimers());

describe('domain lookup', () => {
  it('asks the authoritative server and returns registration details', async () => {
    const { engine, fetch } = withRegistry(Response.json({
      ...domain,
      events: [
        { eventAction: 'registration', eventDate: '2026-12-10T02:00:00+02:00' },
        { eventAction: 'expiration', eventDate: '2027-12-10T00:00:00Z' },
      ],
      entities: [
        { roles: ['registrant'], vcardArray: ['vcard', [['fn', {}, 'text', 'Private person']]] },
        { roles: ['registrar'], vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar']]] },
      ],
      nameservers: [{ ldhName: 'NS1.EXAMPLE.COM' }, { ldhName: 'ns2.example.com.' }],
    }));

    await expect(engine.domainLookup(' Example.COM. ')).resolves.toEqual({
      input: ' Example.COM. ', normalizedName: 'example.com', status: 'registered', lookupMethod: 'rdap',
      sourceUrls: [IANA_DNS_URL, query], checkedAt: '2026-12-15T00:00:00.000Z',
      data: { lookupMethod: 'rdap', sourceUrl: query,
        registrar: 'Example Registrar', createdAt: '2026-12-10T00:00:00.000Z',
        expiresAt: '2027-12-10T00:00:00.000Z', ageDays: 5, nameservers: ['ns1.example.com', 'ns2.example.com'] },
    });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([IANA_DNS_URL, query]);
  });

  it('keeps missing or invalid fields empty on an otherwise matching record', async () => {
    const { engine } = withRegistry(Response.json({ ...domain,
      events: [{ eventAction: 'registration', eventDate: 'not a date' },
        { eventAction: 'expiration', eventDate: '2027-02-30T00:00:00Z' }],
      entities: [{ roles: ['registrar'], handle: '123' }],
    }));
    await expect(engine.domainLookup('example.com')).resolves.toMatchObject({ status: 'registered',
      data: { registrar: null, createdAt: null, expiresAt: null, ageDays: null, nameservers: null } });
  });

  it.each([
    [() => Response.json({ errorCode: 404 }, { status: 404 }), 'not_found'],
    [() => new Response('<html>proxy error</html>', { status: 404 }), 'unknown'],
    [() => Response.json({ message: 'route missing' }, { status: 404 }), 'unknown'],
    [() => Response.json({}, { status: 403 }), 'unknown'],
    [() => Response.json({}, { status: 500 }), 'unknown'],
    [() => Response.json({ objectClassName: 'entity', ldhName: 'example.com' }), 'unknown'],
    [() => Response.json({ ...domain, ldhName: 'other.com' }), 'unknown'],
    [() => new Response(null, { status: 429, headers: { 'Retry-After': '30' } }), 'rate_limited'],
  ])('classifies registry response %#: %s', async (response, status) => {
    const result = await withRegistry(response()).engine.domainLookup('example.com');
    expect(result).toMatchObject({ status, data: null });
    if (status === 'rate_limited') expect(result).toHaveProperty('retryAfterSeconds', 30);
  });

  it('skips the network for invalid input and reports unsupported for an unlisted suffix', async () => {
    const { engine, fetch } = withRegistry(Response.json(domain));
    await expect(engine.domainLookup('www.example.com')).resolves.toMatchObject({ status: 'invalid', sourceUrls: [] });
    expect(fetch).not.toHaveBeenCalled();
    await expect(engine.domainLookup('example.unlisted')).resolves.toMatchObject({ status: 'unsupported', sourceUrls: [IANA_DNS_URL] });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([503, 429])('distinguishes IANA failure %s from an unsupported extension', async (status) => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status }));
    await expect(createEngine({ fetch }).domainLookup('example.com')).resolves.toMatchObject({
      status: status === 429 ? 'rate_limited' : 'unknown', sourceUrls: [IANA_DNS_URL],
    });
    expect(fetch).toHaveBeenCalledTimes(status === 503 ? 2 : 1);
  });

  it.each(['https://unlisted.example/', 'http://second.example/', 'https://second.example:8443/', 'https://user@second.example/'])('rejects redirect to %s', async (destination) => {
    const { engine, fetch } = withRegistry(Response.redirect(destination));
    await expect(engine.domainLookup('example.com')).resolves.toMatchObject({ status: 'unknown' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('follows listed HTTPS redirects and reports both registry URLs', async () => {
    const { engine, fetch } = withRegistry(Response.redirect(target));
    fetch.mockResolvedValueOnce(Response.json(domain));
    await expect(engine.domainLookup('example.com')).resolves.toMatchObject({ status: 'registered', sourceUrls: [IANA_DNS_URL, query, target] });
  });

  it('stops after three redirects even when every destination is listed', async () => {
    let hop = 0;
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
      if (url === IANA_DNS_URL) return Response.json(directory);
      return Response.redirect(`${target}?hop=${++hop}`);
    });
    await expect(createEngine({ fetch }).domainLookup('example.com')).resolves.toMatchObject({ status: 'unknown' });
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it('shares the original five-second deadline across a redirect and a slow body', async () => {
    vi.useFakeTimers();
    const fetch: typeof globalThis.fetch = async (url, { signal } = {}) => {
      if (url === IANA_DNS_URL) return Response.json(directory);
      if (url === query) {
        await new Promise((resolve) => setTimeout(resolve, 4_000));
        return Response.redirect(target);
      }
      return new Response(new ReadableStream({ start(stream) {
        signal?.addEventListener('abort', () => stream.error(signal.reason), { once: true });
      } }));
    };
    const result = createEngine({ fetch }).domainLookup('example.com');
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(result).resolves.toMatchObject({ status: 'unknown', sourceUrls: [IANA_DNS_URL, query, target] });
  });

  it('shares confirmed lookups for a minute, preserving each caller’s spelling and check time', async () => {
    let clock = now;
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) => Response.json(url === IANA_DNS_URL ? directory : domain));
    const engine = createEngine({ fetch, now: () => clock });
    const replies = await Promise.all([engine.domainLookup('Example.com'), engine.domainLookup('example.com')]);
    expect(replies.map((reply) => reply.input)).toEqual(['Example.com', 'example.com']);
    clock += 59_999;
    expect((await engine.domainLookup('example.com')).checkedAt).toBe(replies[0].checkedAt);
    expect(fetch).toHaveBeenCalledTimes(2);
    clock += 1;
    expect((await engine.domainLookup('example.com')).checkedAt).not.toBe(replies[0].checkedAt);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('can retry an uncertain lookup and caches a confirmed miss', async () => {
    const { engine, fetch } = withRegistry(new Response(null, { status: 500 }));
    fetch.mockResolvedValueOnce(Response.json({ errorCode: 404 }, { status: 404 }));
    await expect(engine.domainLookup('example.com')).resolves.toMatchObject({ status: 'unknown' });
    await expect(engine.domainLookup('example.com')).resolves.toMatchObject({ status: 'not_found' });
    await expect(engine.domainLookup('example.com')).resolves.toMatchObject({ status: 'not_found' });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('keeps cached data intact if a caller edits their copy', async () => {
    const { engine } = withRegistry(Response.json(domain));
    const first = await engine.domainLookup('example.com');
    expect(first.status).toBe('registered');
    if (first.data) first.data.registrar = 'Edited by caller';
    first.sourceUrls.length = 0;

    await expect(engine.domainLookup('example.com')).resolves.toMatchObject({
      data: { registrar: null }, sourceUrls: [IANA_DNS_URL, query],
    });
  });
});

describe('WHOIS fallback', () => {
  it('uses a configured WHOIS fallback after a successful IANA directory miss', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(directory));
    const query = vi.fn(async () => 'Domain Name: example.ie\nCreation Date: 2026-12-10T00:00:00Z');
    const engine = createEngine({ fetch, now: () => now, whois: createIeWhoisProvider(query) });
    await expect(engine.domainLookup('EXAMPLE.IE.')).resolves.toMatchObject({ input: 'EXAMPLE.IE.',
      status: 'registered', data: { ageDays: 5 }, sourceUrls: [IANA_DNS_URL, 'whois://whois.weare.ie:43/example.ie'] });
    await expect(engine.domainLookup('example.ie')).resolves.toMatchObject({ status: 'registered' });
    expect(query).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([200, 404, 500, 429])('never falls back when IANA supplies an RDAP endpoint (HTTP %s)', async (status) => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ services: [[['ie'], ['https://rdap.example/']]] }))
      .mockResolvedValueOnce(Response.json(status === 200 ? { objectClassName: 'domain', ldhName: 'example.ie' } : { errorCode: status }, { status }));
    const query = vi.fn();
    const engine = createEngine({ fetch, whois: createIeWhoisProvider(query) });
    await expect(engine.domainLookup('example.ie')).resolves.toMatchObject({
      status: ({ 200: 'registered', 404: 'not_found', 500: 'unknown', 429: 'rate_limited' })[status],
    });
    expect(query).not.toHaveBeenCalled();
  });

  it('never falls back after a failed IANA fetch or for an unconfigured extension', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('still offline'))
      .mockResolvedValueOnce(Response.json(directory));
    const query = vi.fn();
    const engine = createEngine({ fetch, whois: createIeWhoisProvider(query) });
    await expect(engine.domainLookup('example.ie')).resolves.toMatchObject({ status: 'unknown' });
    await expect(engine.domainLookup('example.unlisted')).resolves.toMatchObject({ status: 'unsupported' });
    expect(query).not.toHaveBeenCalled();
  });

  it('keeps WHOIS disabled without an injected provider', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(directory));
    await expect(createEngine({ fetch }).domainLookup('example.ie')).resolves.toMatchObject({ status: 'unsupported' });
  });

  it('shares the five-request limit between WHOIS and HTTP', async () => {
    vi.useFakeTimers();
    let active = 0;
    let peak = 0;
    const simulateRequest = async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 10));
      active--;
    };
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
      await simulateRequest();
      return url === IANA_DNS_URL ? Response.json(directory) : Response.json({ name: 'example' });
    });
    const query = vi.fn(async (_host: string, name: string) => {
      await simulateRequest();
      return `Domain Name: ${name}`;
    });
    const engine = createEngine({ fetch, whois: createIeWhoisProvider(query) });
    const batch = engine.domainBulk({ domains: Array.from({ length: 8 }, (_, index) => `test${index}.ie`) });
    await vi.advanceTimersByTimeAsync(10);
    const npm = engine.npmLookup('example');
    await vi.runAllTimersAsync();
    await expect(batch).resolves.toMatchObject({ results: Array.from({ length: 8 }, () => ({ status: 'registered' })) });
    await expect(npm).resolves.toMatchObject({ status: 'exists' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(query).toHaveBeenCalledTimes(8);
    expect(peak).toBe(5);
  });
});
