export type LookupStatus =
  | 'registered'
  | 'exists'
  | 'not_found'
  | 'unsupported'
  | 'rate_limited'
  | 'invalid'
  | 'unknown';

interface LookupContext {
  input: string | null;
  normalizedName: string | null;
  // Domain results only: the protocol used to ask the registry. Absent when no registry was asked.
  lookupMethod?: 'rdap' | 'whois';
  sourceUrls: string[];
  checkedAt: string;
}

type SuccessStatus = 'registered' | 'exists';

type FailedLookup<Status extends Exclude<LookupStatus, SuccessStatus>> = LookupContext & {
  status: Status;
  data: null;
  reason: string;
  retryAfterSeconds?: number;
};

export type InvalidResult = FailedLookup<'invalid'>;

export type LookupResult<Data> =
  | (LookupContext & { status: SuccessStatus; data: Data })
  | FailedLookup<Exclude<LookupStatus, SuccessStatus>>;

export interface DomainData {
  lookupMethod: 'rdap' | 'whois';
  sourceUrl: string;
  registrar: string | null;
  createdAt: string | null;
  expiresAt: string | null;
  ageDays: number | null;
  nameservers: string[] | null;
}

export interface NpmData {
  name: string;
  version: string | null;
  description: string | null;
  repositoryUrl: string | null;
}

export interface PyPiData {
  name: string;
  version: string | null;
  summary: string | null;
  requiresPython: string | null;
  projectUrls: Record<string, string>;
}

export type BulkInput = { domains: string[] } | { name: string; tlds: string[] };

export interface DomainBatch {
  results: LookupResult<DomainData>[];
}

export interface NameCheckInput {
  name: string;
  tlds?: string[];
}

export interface NameCheckResult {
  domains: LookupResult<DomainData>[];
  npm: LookupResult<NpmData>;
  pypi: LookupResult<PyPiData>;
}

interface SupportedTldsData {
  tlds: { tld: string; method: 'rdap' | 'whois' }[];
  sourceUrls: string[];
  checkedAt: string;
}

export type SupportedTldsResult = SupportedTldsData & (
  | { status?: never }
  | { status: 'unknown' | 'rate_limited'; reason: string; retryAfterSeconds?: number }
);
