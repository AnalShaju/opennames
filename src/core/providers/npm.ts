import { z } from 'zod';
import type { HttpContext } from '../http.js';
import type { NpmData } from '../types.js';
import { normalizeNpmName, validateNpmName } from '../validation.js';
import { createPackageLookup } from './package-lookup.js';

const text = z.string().trim().min(1);
const repository = z.union([text, z.object({ url: text }).transform(({ url }) => url)]);
const fields = z.object({
  description: text.catch('').optional(), repository: repository.catch('').optional(),
});
const document = fields.extend({
  name: z.string(),
  'dist-tags': z.object({ latest: text.catch('').optional() }).optional().catch(undefined),
  versions: z.unknown().optional(),
});
const missing = z.object({ error: z.string().regex(/^not found$/i) });

function parse(data: unknown, name: string): NpmData | null {
  const parsed = document.safeParse(data);
  if (!parsed.success || parsed.data.name !== name) return null;

  const version = parsed.data['dist-tags']?.latest || null;
  const versions = parsed.data.versions;
  const release = version && versions && typeof versions === 'object' && Object.hasOwn(versions, version)
    ? fields.safeParse((versions as Record<string, unknown>)[version]).data
    : undefined;

  return { name, version, description: release?.description || parsed.data.description || null,
    repositoryUrl: release?.repository || parsed.data.repository || null };
}

export function createNpmLookup(context: HttpContext) {
  const registry = {
    name: 'npm', parse,
    url: (name: string) => `https://registry.npmjs.org/${encodeURIComponent(name)}`,
    isMissing: (data: unknown) => missing.safeParse(data).success,
  };
  const normalizedLookup = createPackageLookup(context, { ...registry, normalize: normalizeNpmName });
  const exactLookup = createPackageLookup(context, { ...registry, normalize: validateNpmName });

  return async (input: string): ReturnType<typeof normalizedLookup> => {
    const result = await normalizedLookup(input);
    const exactName = validateNpmName(input);
    if (result.status !== 'not_found' || !exactName || exactName === result.normalizedName) return result;

    // Older npm packages can retain uppercase letters. Check their exact spelling only after a lowercase 404.
    const legacy = await exactLookup(input);
    const sourceUrls = [...result.sourceUrls, ...legacy.sourceUrls];
    if (legacy.status === 'exists') return { ...legacy, sourceUrls };
    if (legacy.status === 'not_found') return { ...result, sourceUrls, checkedAt: legacy.checkedAt };
    return { ...legacy, normalizedName: result.normalizedName, sourceUrls };
  };
}
