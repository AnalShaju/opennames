import { afterEach, expect, it, vi } from 'vitest';
import { createEngine, type BulkInput, type NameCheckInput } from '../src/core/index.js';
import { IANA_DNS_URL } from '../src/core/providers/iana.js';
import { createCompositeLookups } from '../src/core/composite.js';

const directory = { services: [[['com', 'net', 'org', 'uk'], ['https://rdap.example/']]] };
const domainRecord = (name: string) => Response.json({ objectClassName: 'domain', ldhName: name });

afterEach(() => vi.useRealTimers());

it('keeps ordered bulk successes when one lookup unexpectedly rejects and deduplicates identical inputs', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const domainLookup = vi.fn(async (input: string) => {
      if (input === 'bad.com') throw new TypeError('private name in error');
      return { input, normalizedName: input, status: 'registered' as const, data: {
        lookupMethod: 'rdap' as const, sourceUrl: 'https://rdap.example/',
        registrar: null, createdAt: null, expiresAt: null, ageDays: null, nameservers: null,
      }, sourceUrls: [], checkedAt: new Date(0).toISOString() };
    });
    const composite = createCompositeLookups({ domainLookup,
      npmLookup: vi.fn(), pypiLookup: vi.fn() }, () => 0);
    await expect(composite.domainBulk({ domains: ['ok.com', 'bad.com', 'ok.com'] })).resolves.toMatchObject({
      results: [{ status: 'registered' }, { input: 'bad.com', status: 'unknown' }, { status: 'registered' }],
    });
    expect(domainLookup).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('"event":"lookup_failure"'));
    expect(log.mock.calls[0][0]).not.toContain('private name in error');
  } finally { log.mockRestore(); }
});

it('keeps domain and package results when another name_check branch rejects', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const domainLookup = vi.fn(async (input: string) => ({ input, normalizedName: input,
      status: 'not_found' as const, data: null, reason: 'missing', sourceUrls: [], checkedAt: new Date(0).toISOString() }));
    const npmLookup = vi.fn(async () => { throw new Error('secret input'); });
    const pypiLookup = vi.fn(async (input: string) => ({ input, normalizedName: input,
      status: 'exists' as const, data: { name: input, version: null, summary: null, requiresPython: null, projectUrls: {} },
      sourceUrls: [], checkedAt: new Date(0).toISOString() }));
    const composite = createCompositeLookups({ domainLookup, npmLookup, pypiLookup }, () => 0);
    await expect(composite.nameCheck({ name: 'sample', tlds: ['com', 'com'] })).resolves.toMatchObject({
      domains: [{ status: 'not_found' }, { status: 'not_found' }], npm: { status: 'unknown' }, pypi: { status: 'exists' },
    });
    expect(domainLookup).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).not.toContain('secret input');
  } finally { log.mockRestore(); }
});

it('keeps bulk results in input order when they finish out of order and shares duplicates', async () => {
  vi.useFakeTimers();
  const completed: string[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
    if (url === IANA_DNS_URL) return Response.json(directory);
    const name = String(url).split('/').at(-1)!;
    await new Promise((resolve) => setTimeout(resolve, name === 'slow.com' ? 100 : 10));
    completed.push(name);
    if (name === 'missing.org') return Response.json({ errorCode: 404 }, { status: 404 });
    if (name === 'failed.net') throw new TypeError('registry offline');
    return domainRecord(name);
  });
  const pending = createEngine({ fetch }).domainBulk({
    domains: ['slow.com', 'missing.org', ' SLOW.COM. ', 'www.slow.com', 'failed.net', 'name.unlisted'],
  });
  await vi.advanceTimersByTimeAsync(100);

  expect(completed).toEqual(['missing.org', 'failed.net', 'slow.com']);
  await vi.runAllTimersAsync();
  await expect(pending).resolves.toMatchObject({ results: [
    { input: 'slow.com', status: 'registered' }, { input: 'missing.org', status: 'not_found' },
    { input: ' SLOW.COM. ', status: 'registered' }, { input: 'www.slow.com', status: 'invalid' },
    { input: 'failed.net', status: 'unknown' }, { input: 'name.unlisted', status: 'unsupported' },
  ] });
  expect(fetch.mock.calls.filter(([url]) => url === 'https://rdap.example/domain/slow.com')).toHaveLength(1);
});

it('applies one label to mixed-case extensions, including compound and unknown extensions', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) => url === IANA_DNS_URL
    ? Response.json(directory) : domainRecord(String(url).split('/').at(-1)!));
  await expect(createEngine({ fetch }).domainBulk({ name: '123', tlds: [' .ORG ', 'COM', 'co.uk', 'example.com', 'unlisted'] }))
    .resolves.toMatchObject({ results: [
      { normalizedName: '123.org', status: 'registered' }, { normalizedName: '123.com', status: 'registered' },
      { normalizedName: '123.co.uk', status: 'registered' }, { status: 'invalid' },
      { normalizedName: '123.unlisted', status: 'unsupported' },
    ] });
  expect(fetch).toHaveBeenCalledTimes(4);
});

it.each([
  null, {}, { domains: [] }, { domains: ['ok.com', 42] }, { domains: 'ok.com' },
  { domains: ['ok.com'], name: 'ok', tlds: ['com'] }, { name: 'ok' }, { name: ' ', tlds: ['com'] },
  { domains: Array(26).fill('ok.com') }, { name: 'ok', tlds: Array(26).fill('com') },
])('rejects malformed or over-limit bulk envelopes without using the network (%#)', async (input) => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  await expect(createEngine({ fetch }).domainBulk(input as BulkInput)).resolves.toMatchObject({ status: 'invalid', data: null, sourceUrls: [] });
  expect(fetch).not.toHaveBeenCalled();
});

it.each([
  { name: '' }, { name: 'ok', tlds: [] }, { name: 'ok', tlds: [null] }, { name: 'ok', tlds: Array(26).fill('com') },
])('rejects a malformed combined request before starting any branch (%#)', async (input) => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  await expect(createEngine({ fetch }).nameCheck(input as NameCheckInput)).resolves.toMatchObject({ status: 'invalid', data: null, sourceUrls: [] });
  expect(fetch).not.toHaveBeenCalled();
});

it('uses the default extensions and keeps npm and domain results even if PyPI fails', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
    if (url === IANA_DNS_URL) return Response.json(directory);
    if (url === 'https://registry.npmjs.org/sample') return Response.json({ name: 'sample' });
    if (url === 'https://pypi.org/pypi/sample/json') return new Response(null, { status: 503 });
    return domainRecord(String(url).split('/').at(-1)!);
  });
  await expect(createEngine({ fetch }).nameCheck({ name: 'sample' })).resolves.toMatchObject({
    domains: ['com', 'net', 'org'].map((tld) => ({ normalizedName: `sample.${tld}`, status: 'registered' })),
    npm: { status: 'exists' }, pypi: { status: 'unknown' },
  });
});

it('checks the lowercase npm name in name_check while retaining the proposed brand', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
    if (url === IANA_DNS_URL) return Response.json(directory);
    if (url === 'https://registry.npmjs.org/motionloom') return Response.json({ name: 'motionloom' });
    if (url === 'https://pypi.org/pypi/motionloom/json') return Response.json({ info: { name: 'motionloom' } });
    return domainRecord(String(url).split('/').at(-1)!);
  });
  await expect(createEngine({ fetch }).nameCheck({ name: ' MotionLoom ', tlds: ['com'] })).resolves.toMatchObject({
    npm: { input: ' MotionLoom ', normalizedName: 'motionloom', status: 'exists' },
    domains: [{ input: 'MotionLoom.com' }],
  });
  expect(fetch.mock.calls.map(([url]) => url)).toContain('https://registry.npmjs.org/motionloom');
  expect(fetch.mock.calls.map(([url]) => url)).not.toContain('https://registry.npmjs.org/MotionLoom');
});

it('applies distinct npm and PyPI name rules in one combined check', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
    if (url === 'https://registry.npmjs.org/motion.__--loom') return Response.json({ name: 'motion.__--loom' });
    if (url === 'https://pypi.org/pypi/motion-loom/json') return Response.json({ info: { name: 'Motion.Loom' } });
    throw new Error(`Unexpected request: ${url}`);
  });
  await expect(createEngine({ fetch }).nameCheck({ name: ' Motion.__--Loom ', tlds: ['com'] })).resolves.toMatchObject({
    npm: { input: ' Motion.__--Loom ', normalizedName: 'motion.__--loom', status: 'exists' },
    pypi: { input: ' Motion.__--Loom ', normalizedName: 'motion-loom', status: 'exists' },
  });
  expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual([
    'https://pypi.org/pypi/motion-loom/json', 'https://registry.npmjs.org/motion.__--loom',
  ]);
});

it('keeps custom extension order and checks packages even when the domain label is invalid', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) => url === 'https://registry.npmjs.org/sample_name'
    ? Response.json({ name: 'sample_name' }) : Response.json({ info: { name: 'sample-name' } }));
  await expect(createEngine({ fetch }).nameCheck({ name: 'sample_name', tlds: ['.NET', 'org'] })).resolves.toMatchObject({
    domains: [{ input: 'sample_name.NET', status: 'invalid' }, { input: 'sample_name.org', status: 'invalid' }],
    npm: { status: 'exists' }, pypi: { status: 'exists', normalizedName: 'sample-name' },
  });
  expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual([
    'https://pypi.org/pypi/sample-name/json', 'https://registry.npmjs.org/sample_name',
  ]);
});

it('shares the five-request limit across a full batch and a simultaneous combined check', async () => {
  vi.useFakeTimers();
  let active = 0;
  let peak = 0;
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 10));
    active--;
    if (url === IANA_DNS_URL) return Response.json(directory);
    if (url === 'https://registry.npmjs.org/sample') return Response.json({ name: 'sample' });
    if (url === 'https://pypi.org/pypi/sample/json') return Response.json({ info: { name: 'sample' } });
    return domainRecord(String(url).split('/').at(-1)!);
  });
  const engine = createEngine({ fetch });
  const bulk = engine.domainBulk({ domains: Array.from({ length: 25 }, (_, index) => `site${index}.com`) });
  const combined = engine.nameCheck({ name: 'sample', tlds: ['org', 'com'] });
  await vi.runAllTimersAsync();

  await expect(bulk).resolves.toMatchObject({ results: Array.from({ length: 25 }, () => ({ status: 'registered' })) });
  await expect(combined).resolves.toMatchObject({ domains: [
    { normalizedName: 'sample.org', status: 'registered' }, { normalizedName: 'sample.com', status: 'registered' },
  ], npm: { status: 'exists' }, pypi: { status: 'exists' } });
  expect(peak).toBe(5);
  expect(fetch.mock.calls.filter(([url]) => url === IANA_DNS_URL)).toHaveLength(1);
});
