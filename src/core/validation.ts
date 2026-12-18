import { domainToASCII } from 'node:url';
import { getDomain, getPublicSuffix } from 'tldts';
import { z } from 'zod';

const nonEmptyName = z.string().trim().min(1);
const hostnameInput = nonEmptyName.regex(/^[a-z0-9.\u0080-\u{10ffff}-]+$/iu);
const dnsLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const publicSuffixOptions = { allowPrivateDomains: false, extractHostname: false };

const npmInput = nonEmptyName.max(214).regex(/^(?:@[a-z0-9._~!'()*-]+\/)?[a-z0-9._~!'()*-]+$/i);
const npmReservedNames = new Set(['node_modules', 'favicon.ico']);
const pypiInput = nonEmptyName.regex(/^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/i);

export function normalizeHostname(input: string): string | null {
  // Check for URL syntax before conversion so a path or port cannot be silently discarded.
  const parsed = hostnameInput.safeParse(input);
  if (!parsed.success) return null;

  const hostname = domainToASCII(parsed.data).toLowerCase().replace(/\.$/, '');
  if (hostname.length > 253 || !hostname.split('.').every((label) => dnsLabel.test(label))) {
    return null;
  }

  return hostname;
}

export function normalizeDomain(input: string): string | null {
  const hostname = normalizeHostname(input);
  return hostname !== null && getDomain(hostname, publicSuffixOptions) === hostname
    ? hostname
    : null;
}

export function normalizeTld(input: string): string | null {
  const suffix = normalizeHostname(input.trim().replace(/^[.\u3002\uff0e\uff61]/u, ''));
  return suffix !== null && getPublicSuffix(suffix, publicSuffixOptions) === suffix
    ? suffix
    : null;
}

export function validateNpmName(input: string): string | null {
  const parsed = npmInput.safeParse(input);
  if (!parsed.success) return null;

  const name = parsed.data;
  if (/^[._-]/.test(name) || npmReservedNames.has(name.toLowerCase())) return null;

  if (name.startsWith('@')) {
    const segments = name.slice(1).split('/');
    if (segments.some((segment) => segment === '.' || segment === '..')) return null;
  }

  return name;
}

export function normalizeNpmName(input: string): string | null {
  return validateNpmName(input)?.toLowerCase() ?? null;
}

export function normalizePyPiName(input: string): string | null {
  const parsed = pypiInput.safeParse(input);
  return parsed.success ? parsed.data.toLowerCase().replace(/[._-]+/g, '-') : null;
}
