import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCache } from '../src/core/cache.js';
import { createHttpContext } from '../src/core/http.js';

const sourceUrl = 'https://registry.example/record';
const noon = Date.parse('2026-12-14T12:00:00Z');

afterEach(() => vi.useRealTimers());

describe('shared HTTP requests', () => {
  it('retries one temporary network failure and returns the successful response', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockRejectedValueOnce(new TypeError('connection reset'))
      .mockImplementationOnce(async () => Response.json({ ok: true }));
    const request = createHttpContext({ fetch }).requestJson(sourceUrl);
    await expect(request).resolves.toMatchObject({ kind: 'json', httpStatus: 200, data: { ok: true },
      sourceUrls: [sourceUrl, sourceUrl] });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('does not retry a registry 429 or a long Retry-After on 503', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async () => new Response(null, { status: 429, headers: { 'Retry-After': '30' } }))
      .mockImplementationOnce(async () => new Response(null, { status: 503, headers: { 'Retry-After': '30' } }));
    const context = createHttpContext({ fetch });
    await expect(context.requestJson(sourceUrl)).resolves.toMatchObject({ kind: 'rate_limited', retryAfterSeconds: 30 });
    await expect(context.requestJson(sourceUrl)).resolves.toMatchObject({ kind: 'invalid_json', httpStatus: 503 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('waits for a short Retry-After on 503 before the one retry', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockImplementationOnce(async () => new Response(null, { status: 503, headers: { 'Retry-After': '1' } }))
      .mockImplementationOnce(async () => Response.json({ ok: true }));
    const pending = createHttpContext({ fetch, now: () => noon }).requestJson(sourceUrl);
    await vi.advanceTimersByTimeAsync(999);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toMatchObject({ kind: 'json', httpStatus: 200 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('keeps the status, source, and JSON of a non-success response for the provider', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      Response.json({ errorCode: 404 }, { status: 404 }),
    );
    const context = createHttpContext({ fetch, now: () => noon });

    await expect(context.requestJson(sourceUrl)).resolves.toMatchObject({
      kind: 'json', httpStatus: 404, sourceUrl, data: { errorCode: 404 },
      checkedAt: '2026-12-14T12:00:00.000Z',
    });
    expect(fetch).toHaveBeenCalledWith(sourceUrl, expect.objectContaining({ redirect: 'manual' }));
  });

  it('times out when the response body stalls after the headers arrive', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const fetch: typeof globalThis.fetch = async (_url, options) => {
      signal = options?.signal ?? undefined;
      return new Response(new ReadableStream({
        start(stream) {
          signal?.addEventListener('abort', () => stream.error(signal?.reason), { once: true });
        },
      }));
    };
    const request = createHttpContext({ fetch }).requestJson(sourceUrl);

    await vi.advanceTimersByTimeAsync(4_999);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(signal?.aborted).toBe(true);
    await expect(request).resolves.toMatchObject({ kind: 'timeout', httpStatus: 200, sourceUrl });
  });

  it.each([
    ['30', 30],
    ['Mon, 14 Dec 2026 12:00:30 GMT', 30],
    ['Monday, 14-Dec-26 12:00:30 GMT', 30],
    ['Mon Dec 14 12:00:30 2026', 30],
    ['Mon, 14 Dec 2026 11:59:59 GMT', 0],
    ['5.5', undefined],
    ['9007199254740992', undefined],
    ['tomorrow', undefined],
  ])('interprets Retry-After %s on a 429 as %s seconds', async (header, seconds) => {
    const cancelled = vi.fn();
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(
      new ReadableStream({ cancel: cancelled }),
      { status: 429, headers: { 'Retry-After': header } },
    ));
    const result = await createHttpContext({ fetch, now: () => noon }).requestJson(sourceUrl);

    expect(result).toMatchObject({ kind: 'rate_limited', httpStatus: 429, sourceUrl });
    expect(result).toHaveProperty('retryAfterSeconds', seconds);
    expect(cancelled).toHaveBeenCalledOnce();
  });

  it('reports invalid JSON without treating the request as a missing record', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response('<html>error</html>'));

    await expect(createHttpContext({ fetch }).requestJson(sourceUrl)).resolves.toMatchObject({
      kind: 'invalid_json', httpStatus: 200, sourceUrl,
    });
  });

  it('reports a redirect without automatically contacting the destination', async () => {
    const location = 'https://other.example/record';
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.redirect(location));
    const result = await createHttpContext({ fetch }).requestJson(sourceUrl);

    expect(result).toMatchObject({ kind: 'redirect', httpStatus: 302, sourceUrl, location });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('starts only five operations at once and frees a slot after a failure', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (String(url).endsWith('/0')) throw new TypeError('network disconnected');
      return Response.json({ ok: true });
    });
    const context = createHttpContext({ fetch });
    const requests = Array.from({ length: 6 }, (_, index) => context.requestJson(`${sourceUrl}/${index}`));

    await vi.advanceTimersByTimeAsync(99);
    expect(fetch).toHaveBeenCalledTimes(5);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch).toHaveBeenCalledTimes(6);
    await vi.advanceTimersByTimeAsync(100);
    await vi.runAllTimersAsync();

    await expect(requests[0]).resolves.toMatchObject({ kind: 'network_error', httpStatus: null });
    await expect(requests[5]).resolves.toMatchObject({ kind: 'json', httpStatus: 200 });
  });
});

describe('in-memory cache', () => {
  it('shares an in-flight load and keeps its original timestamp until 60 seconds elapse', async () => {
    let now = noon;
    const cache = createCache<{ checkedAt: number }>({ ttlMs: 60_000, maxEntries: 1_000, now: () => now });
    const load = vi.fn(async () => ({ checkedAt: now }));
    const first = cache.getOrLoad('com:example.com', load, () => true);
    const same = cache.getOrLoad('com:example.com', load, () => true);

    expect(await Promise.all([first, same])).toEqual([{ checkedAt: noon }, { checkedAt: noon }]);
    expect(load).toHaveBeenCalledTimes(1);
    now += 59_999;
    await expect(cache.getOrLoad('com:example.com', load, () => true)).resolves.toEqual({ checkedAt: noon });
    now += 1;
    await expect(cache.getOrLoad('com:example.com', load, () => true)).resolves.toEqual({ checkedAt: noon + 60_000 });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('allows a new call after rejected or non-cacheable results', async () => {
    const cache = createCache<string>({ ttlMs: 60_000, maxEntries: 1_000 });
    const load = vi.fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('network disconnected'))
      .mockResolvedValueOnce('rate_limited')
      .mockResolvedValue('registered');
    const lookup = () => cache.getOrLoad('example.com', load, (result) => result === 'registered');

    await expect(lookup()).rejects.toThrow('network disconnected');
    await expect(lookup()).resolves.toBe('rate_limited');
    await expect(lookup()).resolves.toBe('registered');
    await expect(lookup()).resolves.toBe('registered');
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('evicts the oldest stored entry when it reaches capacity', async () => {
    const cache = createCache<string>({ ttlMs: 60_000, maxEntries: 2 });
    const first = vi.fn(async () => 'first');
    const second = vi.fn(async () => 'second');
    await cache.getOrLoad('a', first, () => true);
    await cache.getOrLoad('b', second, () => true);
    await cache.getOrLoad('c', async () => 'third', () => true);
    await cache.getOrLoad('b', second, () => true);
    await cache.getOrLoad('a', first, () => true);

    expect(first).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(1);
  });
});
