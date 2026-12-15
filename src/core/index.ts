import { createCompositeLookups } from './composite.js';
import { createDomainLookups } from './domain.js';
import { createHttpContext } from './http.js';
import { createNpmLookup } from './providers/npm.js';
import { createPyPiLookup } from './providers/pypi.js';
import type { WhoisProvider } from './providers/whois.js';

export interface EngineOptions {
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  whois?: WhoisProvider;
}

export function createEngine(options: EngineOptions = {}) {
  const context = createHttpContext(options);
  const single = { ...createDomainLookups(context, options.whois), npmLookup: createNpmLookup(context), pypiLookup: createPyPiLookup(context) };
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
