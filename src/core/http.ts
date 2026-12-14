import pLimit from 'p-limit';

const maxConcurrentRequests = 5;
const requestTimeoutMs = 5_000;
const redirectStatuses = new Set([301, 302, 303, 307, 308]);
const rfc850Date = /^[A-Z][a-z]+, \d{2}-[A-Z][a-z]{2}-\d{2} \d{2}:\d{2}:\d{2} GMT$/;
const asctimeDate = /^[A-Z][a-z]{2} [A-Z][a-z]{2} (?: \d|\d{2}) \d{2}:\d{2}:\d{2} \d{4}$/;

interface HttpOptions {
  fetch?: typeof globalThis.fetch;
  now?: () => number;
}

interface RequestMetadata {
  sourceUrl: string;
  checkedAt: string;
}

type JsonRequestResult = RequestMetadata & (
  | { kind: 'json'; httpStatus: number; headers: Headers; data: unknown }
  | { kind: 'invalid_json'; httpStatus: number }
  | { kind: 'redirect'; httpStatus: number; location: string | null }
  | { kind: 'rate_limited'; httpStatus: 429; retryAfterSeconds: number | undefined }
  | { kind: 'timeout' | 'network_error'; httpStatus: number | null }
);

export interface HttpContext {
  now(): number;
  requestJson(sourceUrl: string): Promise<JsonRequestResult>;
}

function parseRetryAfter(header: string | null, now: number): number | undefined {
  const value = header?.trim();
  if (!value) return undefined;

  if (/^\d+$/.test(value)) {
    const seconds = Number(value);
    return Number.isSafeInteger(seconds) ? seconds : undefined;
  }

  const isAsctime = asctimeDate.test(value);
  const date = Date.parse(isAsctime ? `${value} GMT` : value);
  if (!Number.isFinite(date)) return undefined;
  if (!isAsctime && !rfc850Date.test(value) && new Date(date).toUTCString() !== value) return undefined;
  return Math.max(0, Math.ceil((date - now) / 1_000));
}

export function createHttpContext({ fetch = globalThis.fetch, now = Date.now }: HttpOptions = {}): HttpContext {
  const limit = pLimit(maxConcurrentRequests);

  async function fetchJson(sourceUrl: string): Promise<JsonRequestResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
    const metadata = () => ({ sourceUrl, checkedAt: new Date(now()).toISOString() });
    let httpStatus: number | null = null;

    try {
      const response = await fetch(sourceUrl, { signal: controller.signal, redirect: 'manual' });
      httpStatus = response.status;

      if (response.status === 429) {
        void response.body?.cancel().catch(() => {});
        const retryAfterSeconds = parseRetryAfter(response.headers.get('retry-after'), now());
        return { ...metadata(), kind: 'rate_limited', httpStatus: 429, retryAfterSeconds };
      }

      if (redirectStatuses.has(httpStatus)) {
        void response.body?.cancel().catch(() => {});
        return { ...metadata(), kind: 'redirect', httpStatus, location: response.headers.get('location') };
      }

      try {
        const data: unknown = await response.json();
        return { ...metadata(), kind: 'json', httpStatus, headers: response.headers, data };
      } catch (error) {
        if (error instanceof SyntaxError) return { ...metadata(), kind: 'invalid_json', httpStatus };
        throw error;
      }
    } catch {
      const kind = controller.signal.aborted ? 'timeout' : 'network_error';
      return { ...metadata(), kind, httpStatus };
    } finally {
      clearTimeout(timeout);
    }
  }

  return { now, requestJson: (sourceUrl) => limit(() => fetchJson(sourceUrl)) };
}
