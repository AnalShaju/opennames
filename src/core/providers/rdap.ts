import { z } from 'zod';
import type { HttpContext } from '../http.js';
import { domainNotFound, failureReason } from '../reasons.js';
import type { DomainData, LookupResult } from '../types.js';
import { normalizeDomain, normalizeHostname } from '../validation.js';
import type { RdapDirectory } from './iana.js';

const dayMs = 24 * 60 * 60 * 1_000;
const dateTime = z.iso.datetime({ offset: true });
const record = z.object({
  objectClassName: z.literal('domain'), ldhName: z.unknown().optional(), unicodeName: z.unknown().optional(),
  events: z.unknown().optional(), entities: z.unknown().optional(), nameservers: z.unknown().optional(),
});
const event = z.object({ eventAction: z.string(), eventDate: dateTime });
const entity = z.object({ roles: z.array(z.string()), vcardArray: z.unknown().optional() });
const nameserver = z.object({ ldhName: z.unknown().optional(), unicodeName: z.unknown().optional() });
const missing = z.object({ errorCode: z.literal(404) });
const rdapMediaType = /^application\/rdap\+json\s*(?:;|$)/i;

type RdapResponse = Awaited<ReturnType<HttpContext['requestJson']>>;

// RFC 7480 section 5.3 makes the body of a negative answer optional. Without one, require the RDAP media
// type from the exact URL built from the IANA directory, so a web server or proxy 404 does not count.
function isNegativeAnswer(response: RdapResponse, requestedUrl: string): boolean {
  if (response.httpStatus !== 404) return false;
  if (response.kind === 'json') return missing.safeParse(response.data).success;
  return response.kind === 'invalid_json' && response.emptyBody && response.sourceUrl === requestedUrl
    && rdapMediaType.test(response.headers.get('content-type') ?? '');
}

function entries(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function eventDate(events: unknown, action: string): string | null {
  for (const value of entries(events)) {
    const parsed = event.safeParse(value);
    if (parsed.success && parsed.data.eventAction === action) {
      const time = Date.parse(parsed.data.eventDate);
      if (Number.isFinite(time)) return new Date(time).toISOString();
    }
  }
  return null;
}

function registrarName(entities: unknown): string | null {
  for (const value of entries(entities)) {
    const parsed = entity.safeParse(value);
    if (!parsed.success || !parsed.data.roles.includes('registrar')) continue;
    const [kind, fields] = entries(parsed.data.vcardArray);
    if (kind !== 'vcard') continue;
    for (const field of entries(fields)) {
      const [name, , , text] = entries(field);
      if (name === 'fn' && typeof text === 'string' && text.trim()) return text.trim();
    }
  }
  return null;
}

function readNameservers(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const result = new Set<string>();
  for (const item of value) {
    const parsed = nameserver.safeParse(item);
    if (!parsed.success) continue;
    const name = parsed.data.ldhName ?? parsed.data.unicodeName;
    const hostname = typeof name === 'string' ? normalizeHostname(name) : null;
    if (hostname) result.add(hostname);
  }
  return value.length > 0 && result.size === 0 ? null : [...result];
}

function isListedOrigin(url: URL, directory: RdapDirectory): boolean {
  if (url.protocol !== 'https:' || url.username || url.password) return false;
  for (const bases of directory.values()) {
    if (bases.some((base) => new URL(base).origin === url.origin)) return true;
  }
  return false;
}

export async function lookupRdap(context: HttpContext, directory: RdapDirectory, baseUrl: string, domain: string): Promise<LookupResult<DomainData>> {
  const url = new URL(`domain/${encodeURIComponent(domain)}`, baseUrl).href;
  const response = await context.requestJson(url, {
    accept: 'application/rdap+json, application/json',
    canRedirectTo: (next) => isListedOrigin(next, directory),
  });
  const metadata = { input: domain, normalizedName: domain, lookupMethod: 'rdap' as const,
    sourceUrls: [...new Set(response.sourceUrls)], checkedAt: response.checkedAt };
  if (response.kind === 'rate_limited') {
    return { ...metadata, status: 'rate_limited', data: null, reason: failureReason(response, 'The RDAP registry'), retryAfterSeconds: response.retryAfterSeconds };
  }
  if (isNegativeAnswer(response, url)) {
    return { ...metadata, status: 'not_found', data: null, reason: domainNotFound };
  }
  if (response.kind === 'json') {
    const parsed = record.safeParse(response.data);
    if (response.httpStatus === 200 && parsed.success) {
      const name = parsed.data.ldhName ?? parsed.data.unicodeName;
      if (typeof name === 'string' && normalizeDomain(name) === domain) {
        const createdAt = eventDate(parsed.data.events, 'registration');
        const elapsed = createdAt ? Date.parse(metadata.checkedAt) - Date.parse(createdAt) : -1;
        return { ...metadata, status: 'registered', data: {
          lookupMethod: 'rdap', sourceUrl: response.sourceUrl,
          createdAt, expiresAt: eventDate(parsed.data.events, 'expiration'),
          ageDays: elapsed >= 0 ? Math.floor(elapsed / dayMs) : null,
          registrar: registrarName(parsed.data.entities), nameservers: readNameservers(parsed.data.nameservers),
        } };
      }
    }
  }
  return { ...metadata, status: 'unknown', data: null, reason: failureReason(response, 'The RDAP registry') };
}
