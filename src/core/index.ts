import { createCompositeLookups } from './composite.js';
import { createDomainLookups } from './domain.js';
import { createHttpContext } from './http.js';
import { withLookupCache, type LookupCache } from './lookup-cache.js';
import { createNpmLookup } from './providers/npm.js';
import { createPyPiLookup } from './providers/pypi.js';
import type { WhoisProvider } from './providers/whois.js';
import { normalizeDomain, normalizeNpmName, normalizePyPiName } from './validation.js';

export interface EngineOptions {
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  whois?: WhoisProvider;
  cache?: LookupCache;
}

export function createEngine(options: EngineOptions = {}) {
  const context = createHttpContext(options);
  const domains = createDomainLookups(context, options.whois);
  const npmLookup = createNpmLookup(context);
  const pypiLookup = createPyPiLookup(context);
  const cache = options.cache && {
    read: (key: string) => context.runLimited(() => options.cache!.read(key)),
    write: (key: string, response: Response) => context.runLimited(() => options.cache!.write(key, response)),
  };
  const single = cache ? {
    ...domains,
    domainLookup: withLookupCache('domain', normalizeDomain, domains.domainLookup, cache, context.now),
    npmLookup: withLookupCache('npm', normalizeNpmName, npmLookup, cache, context.now),
    pypiLookup: withLookupCache('pypi', normalizePyPiName, pypiLookup, cache, context.now),
  } : { ...domains, npmLookup, pypiLookup };
  return { ...single, ...createCompositeLookups(single, context.now) };
}

export {
  normalizeDomain,
  normalizeNpmName,
  normalizePyPiName,
  normalizeTld,
} from './validation.js';

export type { WhoisProvider } from './providers/whois.js';

export type {
  BulkInput,
  DomainBatch,
  DomainData,
  InvalidResult,
  LookupResult,
  LookupStatus,
  NameCheckInput,
  NameCheckResult,
  NpmData,
  PyPiData,
  SupportedTldsResult,
} from './types.js';
