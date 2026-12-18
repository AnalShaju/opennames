import { expect, it, vi } from 'vitest';
import { createEngine } from '../src/core/index.js';

const url = 'https://pypi.org/pypi/friendly-bard/json';
const name = 'friendly-bard';

it('normalizes aliases and reads project metadata without visiting project links', async () => {
  const projectUrls = { Source: 'http://127.0.0.1/project' };
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ info: {
    name: 'Friendly.Bard', version: '1.2.0', summary: 'A friendly package', requires_python: '>=3.10',
    project_urls: { ...projectUrls, 'Broken link': null },
  } }));
  const engine = createEngine({ fetch, now: () => 0 });

  await expect(engine.pypiLookup('Friendly_Bard')).resolves.toEqual({
    input: 'Friendly_Bard', normalizedName: name, status: 'exists', sourceUrls: [url],
    checkedAt: '1970-01-01T00:00:00.000Z',
    data: { name: 'Friendly.Bard', version: '1.2.0', summary: 'A friendly package', requiresPython: '>=3.10', projectUrls },
  });
  await expect(engine.pypiLookup('FRIENDLY.BARD')).resolves.toMatchObject({ status: 'exists', input: 'FRIENDLY.BARD' });
  expect(fetch.mock.calls.map(([target]) => target)).toEqual([url]);
});

it('accepts an identified project without optional fields', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ info: { name } }));
  await expect(createEngine({ fetch }).pypiLookup(name)).resolves.toMatchObject({
    status: 'exists', data: { name, version: null, summary: null, requiresPython: null, projectUrls: {} },
  });
});

it('uses one canonical PyPI URL for case and separator variants', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ info: { name: 'Friendly.Bard' } }));
  const engine = createEngine({ fetch });
  for (const input of ['FRIENDLY_BARD', 'Friendly--__..Bard', ' friendly.bard ']) {
    await expect(engine.pypiLookup(input)).resolves.toMatchObject({
      input, normalizedName: 'friendly-bard', status: 'exists', sourceUrls: [url],
    });
  }
  expect(fetch.mock.calls.map(([target]) => target)).toEqual([url]);
});

it('rejects npm-only scoped syntax before contacting PyPI', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  await expect(createEngine({ fetch }).pypiLookup('@scope/package')).resolves.toMatchObject({
    input: '@scope/package', normalizedName: null, status: 'invalid', sourceUrls: [],
  });
  expect(fetch).not.toHaveBeenCalled();
});

it.each([
  [() => Response.json({ message: 'Not Found' }, { status: 404 }), 'not_found'],
  [() => new Response('<html>404</html>', { status: 404 }), 'unknown'],
  [() => Response.json({ error: 'Not found' }, { status: 404 }), 'unknown'],
  [() => Response.json({ info: { name: 'other-project' } }), 'unknown'],
  [() => Response.json({ info: { version: '1.2.0' } }), 'unknown'],
  [() => new Response(null, { status: 429, headers: { 'Retry-After': '15' } }), 'rate_limited'],
])('classifies response %# as %s', async (reply, status) => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(reply());
  const result = await createEngine({ fetch }).pypiLookup(name);
  expect(result).toMatchObject({ status, sourceUrls: [url], data: null });
  if (status === 'rate_limited') expect(result).toHaveProperty('retryAfterSeconds', 15);
});

it('rejects version requirements locally and retries network failures on demand', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(Response.json({ message: 'Not Found' }, { status: 404 }));
  const engine = createEngine({ fetch });
  await expect(engine.pypiLookup(`${name}==1.0`)).resolves.toMatchObject({ status: 'invalid', sourceUrls: [] });
  expect(fetch).not.toHaveBeenCalled();
  await expect(engine.pypiLookup(name)).resolves.toMatchObject({ status: 'not_found' });
  await expect(engine.pypiLookup(name)).resolves.toMatchObject({ status: 'not_found' });
  await expect(engine.pypiLookup('Friendly_Bard')).resolves.toMatchObject({ status: 'not_found' });
  expect(fetch).toHaveBeenCalledTimes(2);
});
