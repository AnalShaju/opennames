import type { LookupCache } from './core/lookup-cache.js';

export interface CacheBudget {
  origin: string;
  remaining: number;
  cacheEntries: number;
}

interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

export function createWorkerLookupCache(getBudget: () => CacheBudget | undefined,
  getCache: () => EdgeCache): LookupCache {
  const requestFor = (key: string, budget: CacheBudget) =>
    new Request(new URL(`/__opennames_cache/${key}`, budget.origin));

  return {
    async read(key) {
      const budget = getBudget();
      if (!budget || budget.cacheEntries <= 0 || budget.remaining <= 0) return undefined;
      budget.cacheEntries--;
      budget.remaining--;
      return await getCache().match(requestFor(key, budget)) ?? null;
    },
    async write(key, response) {
      const budget = getBudget();
      if (!budget || budget.remaining <= 0) return;
      budget.remaining--;
      await getCache().put(requestFor(key, budget), response);
    },
  };
}
