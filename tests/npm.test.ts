import { expect, it, vi } from 'vitest';
import { createEngine } from '../src/core/index.js';

const url = 'https://registry.npmjs.org/%40scope%2Fpackage';
const name = '@scope/package';

it('encodes the scoped name and reads the version tagged latest', async () => {
  const repository = 'http://127.0.0.1/example-repo';
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({
    name, description: 'Older package description', 'dist-tags': { latest: '1.2.0', next: '2.0.0' },
    versions: {
      '1.2.0': { description: 'Current release', repository: { type: 'git', url: repository } },
      '2.0.0': { description: 'Preview release' },
    },
  }));

  await expect(createEngine({ fetch, now: () => 0 }).npmLookup(' @scope/package ')).resolves.toEqual({
    input: ' @scope/package ', normalizedName: name, status: 'exists', sourceUrls: [url],
    checkedAt: '1970-01-01T00:00:00.000Z',
    data: { name, version: '1.2.0', description: 'Current release', repositoryUrl: repository },
  });
  expect(fetch.mock.calls.map(([target]) => target)).toEqual([url]);
});

it('accepts a matching package when optional fields are absent', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ name }));
  await expect(createEngine({ fetch }).npmLookup(name)).resolves.toMatchObject({
    status: 'exists', data: { name, version: null, description: null, repositoryUrl: null },
  });
});

it.each([
  [() => Response.json({ error: 'Not found' }, { status: 404 }), 'not_found'],
  [() => new Response('<html>404</html>', { status: 404 }), 'unknown'],
  [() => Response.json({ message: 'Not Found' }, { status: 404 }), 'unknown'],
  [() => Response.json({ name: '@scope/other' }), 'unknown'],
  [() => Response.json({ 'dist-tags': { latest: '1.2.0' } }), 'unknown'],
  [() => new Response(null, { status: 429, headers: { 'Retry-After': '15' } }), 'rate_limited'],
])('classifies response %# as %s', async (reply, status) => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(reply());
  const result = await createEngine({ fetch }).npmLookup(name);
  expect(result).toMatchObject({ status, sourceUrls: [url], data: null });
  if (status === 'rate_limited') expect(result).toHaveProperty('retryAfterSeconds', 15);
});

it('rejects version selectors locally and retries transient failures on demand', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(Response.json({ name }));
  const engine = createEngine({ fetch });
  await expect(engine.npmLookup(`${name}@latest`)).resolves.toMatchObject({ status: 'invalid', sourceUrls: [] });
  expect(fetch).not.toHaveBeenCalled();
  await expect(engine.npmLookup(name)).resolves.toMatchObject({ status: 'exists' });
  await expect(engine.npmLookup(name)).resolves.toMatchObject({ status: 'exists' });
  await expect(engine.npmLookup(name)).resolves.toMatchObject({ status: 'exists' });
  expect(fetch).toHaveBeenCalledTimes(2);
});

it.each(['MotionLoom', 'MOTIONLOOM', 'motionloom', ' MotionLoom '])(
  'checks %j using its lowercase npm name', async (input) => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ name: 'motionloom' }));
    await expect(createEngine({ fetch }).npmLookup(input)).resolves.toMatchObject({
      input, normalizedName: 'motionloom', status: 'exists', data: { name: 'motionloom' },
      sourceUrls: ['https://registry.npmjs.org/motionloom'],
    });
    expect(fetch.mock.calls.map(([target]) => target)).toEqual(['https://registry.npmjs.org/motionloom']);
  },
);

it('lowercases both segments of a scoped package and keeps the original input', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ name: '@scope/package' }));
  await expect(createEngine({ fetch }).npmLookup(' @Scope/Package ')).resolves.toMatchObject({
    input: ' @Scope/Package ', normalizedName: '@scope/package', status: 'exists',
    data: { name: '@scope/package' },
  });
  expect(fetch.mock.calls.map(([target]) => target)).toEqual(['https://registry.npmjs.org/%40scope%2Fpackage']);
});

it('keeps punctuation in npm names instead of applying PyPI separator rules', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ name: 'motion.__--loom' }));
  await expect(createEngine({ fetch }).npmLookup(' Motion.__--Loom ')).resolves.toMatchObject({
    input: ' Motion.__--Loom ', normalizedName: 'motion.__--loom', status: 'exists',
    sourceUrls: ['https://registry.npmjs.org/motion.__--loom'],
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('checks the exact spelling of a legacy package only when lowercase is absent', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async (target) => String(target).endsWith('/legacy_name')
    ? Response.json({ error: 'Not found' }, { status: 404 })
    : Response.json({ name: 'Legacy_Name' }));
  await expect(createEngine({ fetch }).npmLookup(' Legacy_Name ')).resolves.toMatchObject({
    input: ' Legacy_Name ', normalizedName: 'Legacy_Name', status: 'exists', data: { name: 'Legacy_Name' },
    sourceUrls: ['https://registry.npmjs.org/legacy_name', 'https://registry.npmjs.org/Legacy_Name'],
  });
  expect(fetch.mock.calls.map(([target]) => target)).toEqual([
    'https://registry.npmjs.org/legacy_name', 'https://registry.npmjs.org/Legacy_Name',
  ]);
});

it('reports a missing mixed-case name only after both spellings are absent', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => Response.json({ error: 'Not found' }, { status: 404 }));
  await expect(createEngine({ fetch }).npmLookup(' MissingPackage ')).resolves.toMatchObject({
    input: ' MissingPackage ', normalizedName: 'missingpackage', status: 'not_found',
    sourceUrls: ['https://registry.npmjs.org/missingpackage', 'https://registry.npmjs.org/MissingPackage'],
  });
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('does not call a mixed-case package available when its legacy lookup is inconclusive', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockImplementationOnce(async () => Response.json({ error: 'Not found' }, { status: 404 }))
    .mockImplementationOnce(async () => new Response(null, { status: 503 }));
  await expect(createEngine({ fetch }).npmLookup('PossibleLegacy')).resolves.toMatchObject({
    input: 'PossibleLegacy', normalizedName: 'possiblelegacy', status: 'unknown',
    sourceUrls: ['https://registry.npmjs.org/possiblelegacy',
      'https://registry.npmjs.org/PossibleLegacy'],
  });
});

it.each(['', '   ', 'bad name', '@scope/', 'package@latest', '../package'])(
  'rejects invalid npm name %j before requesting the registry', async (input) => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    await expect(createEngine({ fetch }).npmLookup(input)).resolves.toMatchObject({
      input, normalizedName: null, status: 'invalid', sourceUrls: [],
    });
    expect(fetch).not.toHaveBeenCalled();
  },
);
