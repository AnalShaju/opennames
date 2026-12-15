import { z } from 'zod';
import type {
  BulkInput, DomainBatch, DomainData, InvalidResult, LookupResult, NameCheckInput, NameCheckResult, NpmData, PyPiData,
} from './types.js';
import { normalizeHostname, normalizeTld } from './validation.js';

const maxBatchSize = 25;
const defaultTlds = ['com', 'net', 'org'];
const names = z.array(z.string()).min(1).max(maxBatchSize);
const nonBlankName = z.string().refine((name) => name.trim().length > 0);
export const bulkInput = z.union([
  z.strictObject({ domains: names }),
  z.strictObject({ name: nonBlankName, tlds: names }),
]);
export const nameCheckInput = z.strictObject({ name: nonBlankName, tlds: names.optional() });

interface SingleLookups {
  domainLookup(name: string): Promise<LookupResult<DomainData>>;
  npmLookup(name: string): Promise<LookupResult<NpmData>>;
  pypiLookup(name: string): Promise<LookupResult<PyPiData>>;
}

export function createCompositeLookups({ domainLookup, npmLookup, pypiLookup }: SingleLookups, now: () => number) {
  function invalid(reason: string, input: string | null = null): InvalidResult {
    return { input: input?.slice(0, 253) ?? null, normalizedName: null, status: 'invalid', data: null,
      reason, sourceUrls: [], checkedAt: new Date(now()).toISOString() };
  }

  function lookupAcrossTlds(name: string, tlds: string[]) {
    const trimmedName = name.trim();
    // A numeric label is valid with a suffix, but a hostname parser can read a bare number as an IP address.
    const labels = normalizeHostname(`${trimmedName}.com`)?.split('.');
    const label = labels?.length === 2 ? labels[0] : null;

    return Promise.all(tlds.map(async (extension) => {
      const input = `${trimmedName}.${extension.trim().replace(/^[.\u3002\uff0e\uff61]/u, '')}`;
      if (!label) return invalid('Enter one domain label, such as example', input);
      const suffix = normalizeTld(extension);
      if (!suffix) return invalid('Enter a domain extension, such as com or co.uk', input);
      return { ...await domainLookup(`${label}.${suffix}`), input };
    }));
  }

  async function domainBulk(input: BulkInput): Promise<DomainBatch | InvalidResult> {
    const parsed = bulkInput.safeParse(input);
    if (!parsed.success) return invalid(`Supply 1 to ${maxBatchSize} domains, or a name and 1 to ${maxBatchSize} extensions`);
    const batch = parsed.data;
    const results = 'domains' in batch
      ? await Promise.all(batch.domains.map((name) => domainLookup(name)))
      : await lookupAcrossTlds(batch.name, batch.tlds);
    return { results };
  }

  async function nameCheck(input: NameCheckInput): Promise<NameCheckResult | InvalidResult> {
    const parsed = nameCheckInput.safeParse(input);
    if (!parsed.success) return invalid(`Supply a name and, optionally, 1 to ${maxBatchSize} extensions`);
    const { name, tlds = defaultTlds } = parsed.data;
    const [domains, npm, pypi] = await Promise.all([lookupAcrossTlds(name, tlds), npmLookup(name), pypiLookup(name)]);
    return { domains, npm, pypi };
  }

  return { domainBulk, nameCheck };
}
