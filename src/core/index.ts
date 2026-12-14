export {
  normalizeDomain,
  normalizeNpmName,
  normalizePyPiName,
  normalizeTld,
} from './validation.js';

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
