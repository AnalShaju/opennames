import { createCache } from '../cache.js';
import type { HttpContext } from '../http.js';
import { failureReason, packageNotFound } from '../reasons.js';
import type { LookupResult } from '../types.js';

interface PackageRegistry<Data> {
  name: string;
  normalize(input: string): string | null;
  url(name: string): string;
  parse(data: unknown, name: string): Data | null;
  isMissing(data: unknown): boolean;
}

export function createPackageLookup<Data>(context: HttpContext, registry: PackageRegistry<Data>) {
  const cache = createCache<LookupResult<Data>>({ ttlMs: 60_000, maxEntries: 1_000, now: context.now });

  async function lookup(name: string): Promise<LookupResult<Data>> {
    const response = await context.requestJson(registry.url(name), { accept: 'application/json' });
    const metadata = { input: name, normalizedName: name, checkedAt: response.checkedAt, sourceUrls: [...new Set(response.sourceUrls)] };

    if (response.kind === 'rate_limited') {
      return { ...metadata, status: 'rate_limited', data: null,
        reason: failureReason(response, registry.name), retryAfterSeconds: response.retryAfterSeconds };
    }
    if (response.kind === 'json' && response.httpStatus === 404 && registry.isMissing(response.data)) {
      return { ...metadata, status: 'not_found', data: null, reason: packageNotFound };
    }
    if (response.kind === 'json' && response.httpStatus === 200) {
      const data = registry.parse(response.data, name);
      if (data !== null) return { ...metadata, status: 'exists', data };
    }
    return { ...metadata, status: 'unknown', data: null, reason: failureReason(response, registry.name) };
  }

  return async (input: string): Promise<LookupResult<Data>> => {
    const name = registry.normalize(input);
    if (!name) {
      return { input: typeof input === 'string' ? input.slice(0, 253) : null, normalizedName: null,
        status: 'invalid', data: null, sourceUrls: [], checkedAt: new Date(context.now()).toISOString(),
        reason: `Enter a valid ${registry.name} package name` };
    }
    const result = await cache.getOrLoad(name, () => lookup(name),
      (answer) => answer.status === 'exists' || answer.status === 'not_found');
    return { ...structuredClone(result), input };
  };
}
