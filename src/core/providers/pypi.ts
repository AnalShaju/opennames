import { z } from 'zod';
import type { HttpContext } from '../http.js';
import type { PyPiData } from '../types.js';
import { normalizePyPiName } from '../validation.js';
import { createPackageLookup } from './package-lookup.js';

const optionalText = z.string().trim().min(1).catch('').optional();
const document = z.object({ info: z.object({
  name: z.string(), version: optionalText, summary: optionalText, requires_python: optionalText,
  project_urls: z.record(z.string(), z.unknown()).optional().catch(undefined),
}) });
const missing = z.object({ message: z.string().regex(/^not found$/i) });

function parse(data: unknown, name: string): PyPiData | null {
  const parsed = document.safeParse(data);
  if (!parsed.success || normalizePyPiName(parsed.data.info.name) !== name) return null;

  const info = parsed.data.info;
  const links = Object.entries(info.project_urls ?? {}).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].trim().length > 0,
  );
  return { name: info.name, version: info.version || null, summary: info.summary || null,
    requiresPython: info.requires_python || null, projectUrls: Object.fromEntries(links) };
}

export function createPyPiLookup(context: HttpContext) {
  return createPackageLookup(context, {
    name: 'PyPI', normalize: normalizePyPiName, parse,
    url: (name) => `https://pypi.org/pypi/${encodeURIComponent(name)}/json`,
    isMissing: (data) => missing.safeParse(data).success,
  });
}
