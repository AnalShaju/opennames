import { createCache } from './cache.js';
import type { HttpContext } from './http.js';
import { createIanaProvider, findRdapBase } from './providers/iana.js';
import { lookupRdap } from './providers/rdap.js';
import type { WhoisProvider } from './providers/whois.js';
import type { DomainData, LookupResult, SupportedTldsResult } from './types.js';
import { normalizeDomain } from './validation.js';

export function createDomainLookups(context: HttpContext, whois?: WhoisProvider) {
  const iana = createIanaProvider(context);
  const cache = createCache<LookupResult<DomainData>>({ ttlMs: 60_000, maxEntries: 1_000, now: context.now });

  async function lookupWhois(provider: WhoisProvider, domain: string, sourceUrls: string[]): Promise<LookupResult<DomainData>> {
    const { sourceUrl, ...result } = await context.runLimited(() => provider.lookup(domain));
    const now = context.now();
    const metadata = { input: domain, normalizedName: domain, lookupMethod: 'whois' as const, checkedAt: new Date(now).toISOString(),
      sourceUrls: sourceUrl ? [...sourceUrls, sourceUrl] : sourceUrls };
    if (result.status !== 'registered') return { ...metadata, ...result };
    if (!sourceUrl) return { ...metadata, status: 'unknown', data: null,
      reason: 'The WHOIS provider returned a record without a source' };

    const elapsed = result.data.createdAt ? now - Date.parse(result.data.createdAt) : -1;
    const ageDays = elapsed >= 0 ? Math.floor(elapsed / (24 * 60 * 60 * 1_000)) : null;
    return { ...metadata, status: 'registered', data: { ...result.data, ageDays,
      lookupMethod: 'whois', sourceUrl } };
  }

  async function lookup(domain: string): Promise<LookupResult<DomainData>> {
    const bootstrap = await iana.load();
    const sourceUrls = [bootstrap.sourceUrl];
    if (bootstrap.status !== 'loaded') {
      const { sourceUrl, ...failure } = bootstrap;
      return { ...failure, input: domain, normalizedName: domain, data: null, sourceUrls: [sourceUrl] };
    }

    const baseUrl = findRdapBase(bootstrap.directory, domain);
    if (!baseUrl) {
      const tld = domain.slice(domain.lastIndexOf('.') + 1);
      if (whois?.supports(tld)) return lookupWhois(whois, domain, sourceUrls);
      return { input: domain, normalizedName: domain, status: 'unsupported', data: null, sourceUrls,
        checkedAt: bootstrap.checkedAt, reason: 'No RDAP or WHOIS lookup is supported for this extension' };
    }

    const result = await lookupRdap(context, bootstrap.directory, baseUrl, domain);
    return { ...result, sourceUrls: [...sourceUrls, ...result.sourceUrls] };
  }

  async function domainLookup(input: string): Promise<LookupResult<DomainData>> {
    const domain = normalizeDomain(input);
    if (!domain) {
      return { input: typeof input === 'string' ? input.slice(0, 253) : null, normalizedName: null,
        status: 'invalid', data: null, sourceUrls: [], checkedAt: new Date(context.now()).toISOString(),
        reason: 'Enter a registrable domain, such as example.com' };
    }
    const result = await cache.getOrLoad(domain, () => lookup(domain),
      (answer) => answer.status === 'registered' || answer.status === 'not_found');
    return { ...structuredClone(result), input };
  }

  async function supportedTlds(): Promise<SupportedTldsResult> {
    const { sourceUrl, ...bootstrap } = await iana.load();
    const sourceUrls = [sourceUrl];
    const methods = new Map<string, 'rdap' | 'whois'>();
    for (const tld of whois?.extensions() ?? []) methods.set(tld, 'whois');
    if (bootstrap.status === 'loaded') {
      for (const tld of bootstrap.directory.keys()) methods.set(tld, 'rdap');
    }

    const ordered = [...methods].sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
    const tlds = ordered.map(([tld, method]) => ({ tld, method }));
    if (bootstrap.status !== 'loaded') {
      return { ...bootstrap, reason: `${bootstrap.reason}; this list is incomplete`, sourceUrls, tlds };
    }
    return { tlds, sourceUrls, checkedAt: bootstrap.checkedAt };
  }

  return { domainLookup, supportedTlds };
}
