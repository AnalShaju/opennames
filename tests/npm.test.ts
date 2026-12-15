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
  await expect(engine.npmLookup(name)).resolves.toMatchObject({ status: 'unknown' });
  await expect(engine.npmLookup(name)).resolves.toMatchObject({ status: 'exists' });
  await expect(engine.npmLookup(name)).resolves.toMatchObject({ status: 'exists' });
  expect(fetch).toHaveBeenCalledTimes(2);
});
