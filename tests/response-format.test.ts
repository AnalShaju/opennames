import { expect, it, vi } from 'vitest';
import { createEngine, type NameCheckResult } from '../src/core/index.js';
import { IANA_DNS_URL } from '../src/core/providers/iana.js';
import { createConfiguredWhoisProvider } from '../src/core/providers/whois.js';

const start = Date.parse('2026-12-19T00:00:00Z');
const directory = { services: [[['com'], ['https://rdap.example/']]] };
const rdapUrl = 'https://rdap.example/domain/example.com';

function registry(reply: (url: string) => Response) {
  return vi.fn<typeof globalThis.fetch>(async (url) => url === IANA_DNS_URL ? Response.json(directory) : reply(String(url)));
}

it('words every confirmed miss the same way across domains and packages', async () => {
  const fetch = registry((url) => {
    if (url.includes('npmjs')) return Response.json({ error: 'Not found' }, { status: 404 });
    if (url.includes('pypi')) return Response.json({ message: 'Not Found' }, { status: 404 });
    return Response.json({ errorCode: 404 }, { status: 404 });
  });
  const whois = createConfiguredWhoisProvider(async () => 'Domain not found.');
  const engine = createEngine({ fetch, whois });
  const { domains, npm, pypi } = await engine.nameCheck({ name: 'example', tlds: ['com', 'io', 'nope'] }) as NameCheckResult;

  for (const result of [domains[0], domains[1], npm, pypi]) {
    expect(result).toMatchObject({ status: 'not_found', data: null, reason: expect.stringMatching(/^No registration record found;/) });
  }
  expect(domains[0]).toHaveProperty('lookupMethod', 'rdap');
  expect(domains[1]).toHaveProperty('lookupMethod', 'whois');
  expect(domains[2]).toMatchObject({ status: 'unsupported' });
  for (const result of [domains[2], npm, pypi]) expect(result).not.toHaveProperty('lookupMethod');
});

it.each([
  ['npm', () => new Response(null, { status: 500 }), 'npm returned HTTP 500'],
  ['npm', () => new Response('<html>', { status: 200 }), 'npm returned an empty or malformed response'],
  ['PyPI', () => Response.json({}, { status: 404 }), 'PyPI returned an unrecognized HTTP 404'],
  ['PyPI', () => Response.json({ info: {} }), 'PyPI returned a record that could not be verified'],
])('says why a %s lookup was inconclusive: %#', async (name, reply, reason) => {
  const engine = createEngine({ fetch: registry(reply) });
  const result = await (name === 'npm' ? engine.npmLookup('example') : engine.pypiLookup('example'));
  expect(result).toMatchObject({ status: 'unknown', reason });
});

it('lists a retried registry URL once', async () => {
  const fetch = registry(() => new Response(null, { status: 503 }));
  const engine = createEngine({ fetch });
  await expect(engine.domainLookup('example.com')).resolves.toMatchObject({ sourceUrls: [IANA_DNS_URL, rdapUrl] });
  await expect(engine.npmLookup('example')).resolves.toMatchObject({ sourceUrls: ['https://registry.npmjs.org/example'] });
  expect(fetch).toHaveBeenCalledTimes(5);
});

it('dates an unsupported extension from when the IANA directory was checked', async () => {
  let now = start;
  const engine = createEngine({ fetch: registry(() => Response.json({})), now: () => now });
  await engine.supportedTlds();
  now += 30 * 60_000;
  await expect(engine.domainLookup('example.nope')).resolves.toMatchObject({
    status: 'unsupported', checkedAt: new Date(start).toISOString(), sourceUrls: [IANA_DNS_URL],
  });
});

it('keeps the original check time and leaves missing registration fields empty', async () => {
  let now = start;
  const engine = createEngine({ fetch: registry(() => Response.json({ objectClassName: 'domain', ldhName: 'example.com' })), now: () => now });
  const first = await engine.domainLookup('example.com');
  now += 30_000;
  await expect(engine.domainLookup('example.com')).resolves.toEqual(first);
  expect(first).toMatchObject({ lookupMethod: 'rdap', checkedAt: new Date(start).toISOString(),
    data: { lookupMethod: 'rdap', registrar: null, createdAt: null, expiresAt: null, ageDays: null, nameservers: null } });
  expect(first).not.toHaveProperty('reason');
});

it('says a supported extension list is incomplete when IANA fails', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 500 }));
  await expect(createEngine({ fetch }).supportedTlds()).resolves.toMatchObject({
    status: 'unknown', reason: 'The IANA directory returned HTTP 500; this list is incomplete',
  });
});
