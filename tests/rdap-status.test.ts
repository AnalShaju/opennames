import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEngine } from '../src/core/index.js';
import { IANA_DNS_URL } from '../src/core/providers/iana.js';

const base = 'https://rdap.verisign.com/com/v1/';
const urlFor = (domain: string) => `${base}domain/${domain}`;
const directory = { services: [[['com'], [base]], [['net'], ['https://rdap.verisign.com/net/v1/']]] };
const rdap = { 'content-type': 'application/rdap+json' };

function withReplies(...replies: (() => Response)[]) {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(Response.json(directory));
  for (const reply of replies) fetch.mockImplementationOnce(async () => reply());
  return { fetch, engine: createEngine({ fetch }) };
}

// How workerd surfaces a connection closed without TLS close_notify.
function droppedBody(status: number, headers: Record<string, string> = rdap, partial?: string) {
  let sent = false;
  return new Response(new ReadableStream({
    pull(stream) {
      if (partial && !sent) {
        sent = true;
        stream.enqueue(new TextEncoder().encode(partial));
      } else stream.error(new Error('Network connection lost.'));
    },
  }), { status, headers });
}

afterEach(() => vi.useRealTimers());

it('reports a matching record as registered', async () => {
  const { engine } = withReplies(() => new Response(JSON.stringify({ objectClassName: 'domain', ldhName: 'GOOGLE.COM' }), { headers: rdap }));
  await expect(engine.domainLookup('google.com')).resolves.toMatchObject({
    status: 'registered', sourceUrls: [IANA_DNS_URL, urlFor('google.com')],
  });
});

describe('authoritative HTTP 404', () => {
  it.each([
    ['linkemeter.com', 'an empty body', () => new Response('', { status: 404, headers: rdap })],
    ['frameorio.com', 'no body', () => new Response(null, { status: 404, headers: rdap })],
    ['linkemeter.com', 'a dropped connection', () => droppedBody(404)],
    ['frameorio.com', 'an RDAP error body', () => Response.json({ errorCode: 404 }, { status: 404, headers: rdap })],
  ])('reports %s with %s as not_found and caches it', async (domain, _shape, reply) => {
    const { engine, fetch } = withReplies(reply);
    const result = await engine.domainLookup(domain);
    expect(result).toMatchObject({ status: 'not_found', data: null, sourceUrls: [IANA_DNS_URL, urlFor(domain)] });
    expect(result).toHaveProperty('reason', expect.stringMatching(/^No registration record found;/));
    expect(result).toHaveProperty('reason', expect.stringContaining('does not confirm'));
    expect(result).toHaveProperty('lookupMethod', 'rdap');
    await expect(engine.domainLookup(domain)).resolves.toMatchObject({ status: 'not_found' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('inconclusive answers', () => {
  it.each([
    ['an empty 404 with no media type', () => new Response(null, { status: 404 })],
    ['an empty 404 labelled HTML', () => new Response(null, { status: 404, headers: { 'content-type': 'text/html' } })],
    ['an empty 404 labelled plain JSON', () => new Response('', { status: 404, headers: { 'content-type': 'application/json' } })],
    ['an HTML error page', () => new Response('<html>Not Found</html>', { status: 404, headers: { 'content-type': 'text/html' } })],
    ['an API route error', () => Response.json({ message: 'no such route' }, { status: 404 })],
    ['truncated JSON', () => new Response('{"errorCode":', { status: 404, headers: rdap })],
    ['a contradictory error code', () => Response.json({ errorCode: 500 }, { status: 404, headers: rdap })],
    ['whitespace only', () => new Response('  ', { status: 404, headers: rdap })],
    ['an empty HTTP 400', () => new Response(null, { status: 400, headers: rdap })],
    ['an empty HTTP 403', () => new Response(null, { status: 403, headers: rdap })],
    ['an empty HTTP 500', () => new Response(null, { status: 500, headers: rdap })],
    ['an empty HTTP 200', () => new Response('', { headers: rdap })],
    ['a malformed HTTP 200', () => new Response('{not json', { headers: rdap })],
    ['a record for another name', () => Response.json({ objectClassName: 'domain', ldhName: 'OTHER.COM' })],
  ])('keeps %s as unknown, with a reason and source', async (_shape, reply) => {
    const { engine } = withReplies(reply, reply);
    const result = await engine.domainLookup('linkemeter.com');
    expect(result).toMatchObject({ status: 'unknown', data: null, sourceUrls: [IANA_DNS_URL, urlFor('linkemeter.com')] });
    expect(result).toHaveProperty('reason', expect.stringMatching(/\S/));
  });

  it.each([
    ['a partly delivered 404', () => droppedBody(404, rdap, '{"errorCode"')],
    ['a dropped 404 that declared a body', () => droppedBody(404, { ...rdap, 'content-length': '120' })],
    ['a dropped HTTP 200', () => droppedBody(200)],
  ])('retries %s once and reports unknown', async (_shape, reply) => {
    const { engine, fetch } = withReplies(reply, reply);
    await expect(engine.domainLookup('linkemeter.com')).resolves.toMatchObject({
      status: 'unknown', reason: 'The RDAP registry could not be reached',
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('does not accept a bodiless 404 reached through a redirect', async () => {
    const { engine } = withReplies(
      () => Response.redirect('https://rdap.verisign.com/elsewhere'),
      () => new Response(null, { status: 404, headers: rdap }),
    );
    await expect(engine.domainLookup('linkemeter.com')).resolves.toMatchObject({ status: 'unknown' });
  });

  it('reports a stalled 404 body as a timeout rather than a miss', async () => {
    vi.useFakeTimers();
    const fetch: typeof globalThis.fetch = async (url, { signal } = {}) => url === IANA_DNS_URL
      ? Response.json(directory)
      : new Response(new ReadableStream({ start(stream) {
        signal?.addEventListener('abort', () => stream.error(signal.reason), { once: true });
      } }), { status: 404, headers: rdap });
    const result = createEngine({ fetch }).domainLookup('linkemeter.com');
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(result).resolves.toMatchObject({ status: 'unknown', reason: 'The RDAP registry did not respond in time' });
  });
});

it('reports a rate limit without caching it', async () => {
  const limited = () => new Response(null, { status: 429, headers: { 'Retry-After': '30' } });
  const { engine, fetch } = withReplies(limited, limited);
  await expect(engine.domainLookup('linkemeter.com')).resolves.toMatchObject({
    status: 'rate_limited', retryAfterSeconds: 30, sourceUrls: [IANA_DNS_URL, urlFor('linkemeter.com')],
  });
  await engine.domainLookup('linkemeter.com');
  expect(fetch).toHaveBeenCalledTimes(3);
});
