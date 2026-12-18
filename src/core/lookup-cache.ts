import type { LookupResult } from './types.js';

export interface LookupCache {
  // null means a cache miss; undefined means this request has no cache budget left.
  read(key: string): Promise<Response | null | undefined>;
  write(key: string, response: Response): Promise<void>;
}

type Registry = 'domain' | 'npm' | 'pypi';

function ttlSeconds(registry: Registry, status: string): number {
  if (status === 'not_found') return 60;
  if (registry === 'domain' && status === 'registered') return 15 * 60;
  if (registry !== 'domain' && status === 'exists') return 5 * 60;
  return 0;
}

function cachedResult<Data>(value: unknown, registry: Registry, normalized: string, now: number): LookupResult<Data> | null {
  if (!value || typeof value !== 'object') return null;
  const result = value as Partial<LookupResult<Data>>;
  const ttl = ttlSeconds(registry, result.status ?? '');
  if (!ttl || typeof result.normalizedName !== 'string' || typeof result.checkedAt !== 'string'
    || !Array.isArray(result.sourceUrls) || !result.sourceUrls.every((url) => typeof url === 'string')) return null;
  const checkedAt = Date.parse(result.checkedAt);
  if (!Number.isFinite(checkedAt) || checkedAt > now || now - checkedAt >= ttl * 1_000) return null;
  if (registry === 'domain' ? result.normalizedName !== normalized : result.normalizedName.toLowerCase() !== normalized) return null;
  if (result.status === 'not_found' ? result.data !== null || typeof result.reason !== 'string'
    : !result.data || typeof result.data !== 'object') return null;
  if (registry === 'domain' && result.status === 'registered') {
    const data = result.data as { lookupMethod?: unknown; sourceUrl?: unknown };
    if (!['rdap', 'whois'].includes(String(data.lookupMethod)) || typeof data.sourceUrl !== 'string') return null;
  }
  return result as LookupResult<Data>;
}

export function withLookupCache<Data>(registry: Registry, normalize: (input: string) => string | null,
  lookup: (input: string) => Promise<LookupResult<Data>>, cache: LookupCache, now: () => number) {
  return async (input: string): Promise<LookupResult<Data>> => {
    const normalized = normalize(input);
    if (!normalized) return lookup(input);
    const key = `v3/${registry}/${encodeURIComponent(normalized)}`;
    let canWrite = false;
    try {
      const response = await cache.read(key);
      if (response !== undefined) {
        canWrite = true;
        if (response) {
          const cached = cachedResult<Data>(await response.json(), registry, normalized, now());
          if (cached) return { ...cached, input };
        }
      }
    } catch (error) {
      console.warn(JSON.stringify({ event: 'lookup_cache_failure', operation: 'read',
        errorType: error instanceof Error ? error.name : 'UnknownError' }));
    }

    const result = await lookup(input);
    const ttl = ttlSeconds(registry, result.status);
    const checkedAt = Date.parse(result.checkedAt);
    const remaining = Math.ceil((checkedAt + ttl * 1_000 - now()) / 1_000);
    if (canWrite && ttl && remaining > 0) {
      try {
        await cache.write(key, Response.json(result, { headers: { 'Cache-Control': `public, max-age=${remaining}` } }));
      } catch (error) {
        console.warn(JSON.stringify({ event: 'lookup_cache_failure', operation: 'write',
          errorType: error instanceof Error ? error.name : 'UnknownError' }));
      }
    }
    return result;
  };
}
