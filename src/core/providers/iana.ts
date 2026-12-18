import { z } from 'zod';
import { createCache } from '../cache.js';
import type { HttpContext } from '../http.js';
import { failureReason } from '../reasons.js';

export const IANA_DNS_URL = 'https://data.iana.org/rdap/dns.json';
const directoryTtlMs = 60 * 60 * 1_000;

const dnsLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const suffix = z.string().max(253).refine((name) => name.split('.').every((label) => dnsLabel.test(label)));
const baseUrl = z.url({ protocol: /^https?$/ }).transform((value, context) => {
  const url = new URL(value);
  if (url.username || url.password || url.href.includes('?') || url.href.includes('#')) {
    context.addIssue({ code: 'custom', message: 'Expected an RDAP base URL without credentials, query, or fragment' });
    return z.NEVER;
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url.href;
});
const bootstrap = z.object({
  services: z.array(z.tuple([z.array(suffix).min(1), z.array(baseUrl).min(1)])).min(1),
});

export type RdapDirectory = ReadonlyMap<string, readonly string[]>;

type IanaLoadResult = { sourceUrl: string; checkedAt: string } & (
  | { status: 'loaded'; directory: RdapDirectory }
  | { status: 'unknown'; reason: string }
  | { status: 'rate_limited'; reason: string; retryAfterSeconds?: number }
);

export function createIanaProvider(context: HttpContext) {
  const cache = createCache<IanaLoadResult>({ ttlMs: directoryTtlMs, maxEntries: 1, now: context.now });

  async function fetchDirectory(): Promise<IanaLoadResult> {
    const response = await context.requestJson(IANA_DNS_URL);
    const { sourceUrl, checkedAt } = response;
    if (response.kind === 'rate_limited') {
      return {
        status: 'rate_limited', reason: failureReason(response, 'The IANA directory'),
        sourceUrl, checkedAt, retryAfterSeconds: response.retryAfterSeconds,
      };
    }
    if (response.kind !== 'json' || response.httpStatus !== 200) {
      return { status: 'unknown', reason: failureReason(response, 'The IANA directory'), sourceUrl, checkedAt };
    }

    const parsed = bootstrap.safeParse(response.data);
    if (!parsed.success) {
      return { status: 'unknown', reason: 'The IANA directory has an invalid format', sourceUrl, checkedAt };
    }

    const directory = new Map<string, readonly string[]>();
    for (const [suffixes, urls] of parsed.data.services) {
      for (const name of suffixes) {
        const key = name.toLowerCase();
        const existing = directory.get(key) ?? [];
        directory.set(key, [...new Set([...existing, ...urls])]);
      }
    }
    return { status: 'loaded', directory, sourceUrl, checkedAt };
  }

  return { load: () => cache.getOrLoad(IANA_DNS_URL, fetchDirectory, (result) => result.status === 'loaded') };
}

export function findRdapBase(directory: RdapDirectory, domain: string): string | null {
  const labels = domain.toLowerCase().replace(/\.$/, '').split('.');
  for (let index = 0; index < labels.length; index++) {
    const urls = directory.get(labels.slice(index).join('.'));
    if (urls?.length) return urls.find((url) => url.startsWith('https://')) ?? urls[0];
  }
  return null;
}
