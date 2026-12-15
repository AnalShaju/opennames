import { z } from 'zod';
import type { DomainData } from '../types.js';
import { normalizeDomain, normalizeHostname } from '../validation.js';

type WhoisResult = { sourceUrl: string | null } & (
  | { status: 'registered'; data: Omit<DomainData, 'ageDays'> }
  | { status: 'not_found' | 'unknown'; data: null; reason: string }
);

export interface WhoisProvider {
  supports(tld: string): boolean;
  extensions(): readonly string[];
  lookup(domain: string): Promise<WhoisResult>;
}

export type WhoisQuery = (host: string, domain: string) => Promise<string>;

const ieHost = 'whois.weare.ie';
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
    return { status: 'not_found', data: null, reason: 'The .ie registry reported no record for this domain', sourceUrl };
  }
  if (missing.length || names.length !== 1 || names[0].toLowerCase() !== domain) {
    return { status: 'unknown', data: null, reason: 'The .ie registry did not provide a conclusive WHOIS answer', sourceUrl };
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
        return { status: 'unknown', data: null, reason: 'The .ie WHOIS request could not be completed', sourceUrl };
      }
    },
  };
}
