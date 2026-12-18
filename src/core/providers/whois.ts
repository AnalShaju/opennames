import { z } from 'zod';
import type { DomainData } from '../types.js';
import { normalizeDomain, normalizeHostname } from '../validation.js';
import { domainNotFound } from '../reasons.js';

type WhoisResult = { sourceUrl: string | null } & (
  | { status: 'registered'; data: Omit<DomainData, 'ageDays' | 'lookupMethod' | 'sourceUrl'> }
  | { status: 'not_found' | 'unknown'; data: null; reason: string }
  | { status: 'rate_limited'; data: null; reason: string; retryAfterSeconds?: number }
);

export interface WhoisProvider {
  supports(tld: string): boolean;
  extensions(): readonly string[];
  lookup(domain: string): Promise<WhoisResult>;
}

export type WhoisQuery = (host: string, domain: string) => Promise<string>;

const ieHost = 'whois.weare.ie';
// .co is configured for future use but disabled because its registry prohibits automated availability checks.
export const configuredWhoisHosts = { io: 'whois.nic.io', co: 'whois.registry.co' } as const;
const activeWhoisExtensions = ['io'] as const;
const minWhoisIntervalMs = 5_000;
const dateTime = z.iso.datetime({ offset: true });
const relevantFields = new Set(['domain name', 'not found', 'registrar', 'creation date', 'registry expiry date', 'name server']);

function readDate(value: string | undefined): string | null {
  if (!dateTime.safeParse(value).success || !value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function parseIeReply(reply: string, domain: string, sourceUrl: string): WhoisResult {
  const fields = new Map<string, string[]>();
  for (const line of reply.split(/\r?\n/)) {
    const separator = line.indexOf(':');
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    if (!relevantFields.has(key)) continue;
    const value = line.slice(separator + 1).trim();
    if (!value) continue;
    const values = fields.get(key);
    if (values) values.push(value);
    else fields.set(key, [value]);
  }

  const names = fields.get('domain name') ?? [];
  const missing = fields.get('not found') ?? [];
  if (!names.length && missing.length === 1 && missing[0].toLowerCase() === domain) {
    return { status: 'not_found', data: null, reason: domainNotFound, sourceUrl };
  }
  if (missing.length || names.length !== 1 || names[0].toLowerCase() !== domain) {
    return { status: 'unknown', data: null, reason: 'The .ie WHOIS service returned an inconclusive response', sourceUrl };
  }

  const nameservers = [...new Set((fields.get('name server') ?? []).map(normalizeHostname).filter((name) => name !== null))];
  return { status: 'registered', sourceUrl, data: {
    registrar: fields.get('registrar')?.[0] ?? null,
    createdAt: readDate(fields.get('creation date')?.[0]),
    expiresAt: readDate(fields.get('registry expiry date')?.[0]),
    nameservers: nameservers.length ? nameservers : null,
  } };
}

export function createIeWhoisProvider(query: WhoisQuery): WhoisProvider {
  return {
    supports: (tld) => tld === 'ie',
    extensions: () => ['ie'],
    async lookup(domain) {
      if (!domain.endsWith('.ie') || normalizeDomain(domain) !== domain) {
        return { status: 'unknown', data: null, reason: 'Expected a validated .ie domain', sourceUrl: null };
      }
      const sourceUrl = `whois://${ieHost}:43/${domain}`;
      try {
        return parseIeReply(await query(ieHost, domain), domain, sourceUrl);
      } catch {
        return { status: 'unknown', data: null, reason: 'The .ie WHOIS service could not be reached', sourceUrl };
      }
    },
  };
}

function parseIoReply(reply: string, domain: string, sourceUrl: string): WhoisResult {
  const lines = reply.split(/\r?\n/).map((line) => line.trim());
  if (lines.some((line) => /^(?:%\s*)?(?:rate limit exceeded|too many queries|quota exceeded|connection quota exceeded|query limit exceeded|temporarily blocked)/i.test(line))) {
    return { status: 'rate_limited', data: null, reason: 'The .io WHOIS service rate limited the request', sourceUrl };
  }
  if (lines.some((line) => /^(?:%\s*)?access denied/i.test(line))) {
    return { status: 'unknown', data: null, reason: 'The .io WHOIS service denied the request', sourceUrl };
  }
  const names = lines.filter((line) => /^domain name\s*:/i.test(line)).map((line) => line.slice(line.indexOf(':') + 1).trim().toLowerCase());
  const missing = lines.some((line) => /^(?:---)?domain not found\.?$/i.test(line));
  if (missing && names.length === 0) {
    return { status: 'not_found', data: null, reason: domainNotFound, sourceUrl };
  }
  if (missing || names.length !== 1 || names[0] !== domain) {
    return { status: 'unknown', data: null, reason: 'The .io WHOIS service returned an inconclusive response', sourceUrl };
  }

  const values = new Map<string, string[]>();
  for (const line of lines) {
    const separator = line.indexOf(':');
    if (separator < 0) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    if (!['registrar', 'creation date', 'registry expiry date', 'name server'].includes(key)) continue;
    const value = line.slice(separator + 1).trim();
    if (value) values.set(key, [...(values.get(key) ?? []), value]);
  }
  const nameservers = [...new Set((values.get('name server') ?? []).map(normalizeHostname).filter((name) => name !== null))];
  return { status: 'registered', sourceUrl, data: {
    registrar: values.get('registrar')?.[0] ?? null,
    createdAt: readDate(values.get('creation date')?.[0]),
    expiresAt: readDate(values.get('registry expiry date')?.[0]),
    nameservers: nameservers.length ? nameservers : null,
  } };
}

export function createConfiguredWhoisProvider(query: WhoisQuery, now: () => number = Date.now): WhoisProvider {
  let lastQueryAt = -Infinity;
  return {
    supports: (tld) => activeWhoisExtensions.some((extension) => extension === tld),
    extensions: () => activeWhoisExtensions,
    async lookup(domain) {
      if (!domain.endsWith('.io') || normalizeDomain(domain) !== domain) {
        return { status: 'unknown', data: null, reason: 'No active WHOIS fallback for this domain', sourceUrl: null };
      }
      const sourceUrl = `whois://${configuredWhoisHosts.io}:43/${domain}`;
      const waitMs = lastQueryAt + minWhoisIntervalMs - now();
      if (waitMs > 0) {
        return { status: 'rate_limited', data: null, sourceUrl: null, retryAfterSeconds: Math.ceil(waitMs / 1_000),
          reason: 'OpenNames limits how often it queries .io WHOIS, so no query was sent' };
      }
      lastQueryAt = now();
      try {
        return parseIoReply(await query(configuredWhoisHosts.io, domain), domain, sourceUrl);
      } catch {
        return { status: 'unknown', data: null, reason: 'The .io WHOIS service could not be reached', sourceUrl };
      }
    },
  };
}
