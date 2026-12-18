import pLimit from 'p-limit';

const maxConcurrentRequests = 5;
const requestTimeoutMs = 5_000;
const retryDelayMs = 100;
const maxRedirects = 3;
const redirectStatuses = new Set([301, 302, 303, 307, 308]);
const rfc850Date = /^[A-Z][a-z]+, \d{2}-[A-Z][a-z]{2}-\d{2} \d{2}:\d{2}:\d{2} GMT$/;
const asctimeDate = /^[A-Z][a-z]{2} [A-Z][a-z]{2} (?: \d|\d{2}) \d{2}:\d{2}:\d{2} \d{4}$/;

interface HttpOptions {
  fetch?: typeof globalThis.fetch;
  now?: () => number;
}

interface RequestMetadata {
  sourceUrl: string;
  sourceUrls: readonly string[];
  checkedAt: string;
}

interface RequestOptions {
  accept?: string;
  canRedirectTo?: (url: URL) => boolean;
}

type JsonRequestResult = RequestMetadata & (
  | { kind: 'json'; httpStatus: number; headers: Headers; data: unknown }
  | { kind: 'invalid_json'; httpStatus: number; headers: Headers; emptyBody: boolean }
  | { kind: 'redirect'; httpStatus: number; location: string | null }
  | { kind: 'rate_limited'; httpStatus: 429; retryAfterSeconds: number | undefined }
  | { kind: 'timeout' | 'network_error'; httpStatus: number | null }
);

export interface HttpContext {
  now(): number;
  runLimited<T>(task: () => Promise<T>): Promise<T>;
  requestJson(sourceUrl: string, options?: RequestOptions): Promise<JsonRequestResult>;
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

// Verisign answers a missing name with a bodiless 404 and drops the connection without closing TLS.
// The Workers runtime reports that as a read error, so treat a 404 that delivered no bytes as empty.
async function readBody(response: Response, signal: AbortSignal): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let body = '';
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return body + decoder.decode();
      received += value.byteLength;
      body += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    const length = response.headers.get('content-length');
    if (response.status === 404 && received === 0 && !signal.aborted && (length === null || length === '0')) return '';
    throw error;
  }
}

export function createHttpContext({ fetch = globalThis.fetch, now = Date.now }: HttpOptions = {}): HttpContext {
  const limit = pLimit(maxConcurrentRequests);

  async function fetchJson(sourceUrl: string, options: RequestOptions): Promise<JsonRequestResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
    const sourceUrls: string[] = [];
    const metadata = () => ({ sourceUrl, sourceUrls, checkedAt: new Date(now()).toISOString() });
    let httpStatus: number | null = null;

    try {
      const headers = options.accept ? { accept: options.accept } : undefined;
      for (;;) {
        httpStatus = null;
        sourceUrls.push(sourceUrl);
        const response = await fetch(sourceUrl, { signal: controller.signal, redirect: 'manual', headers });
        httpStatus = response.status;

        if (response.status === 429) {
          void response.body?.cancel().catch(() => {});
          const retryAfterSeconds = parseRetryAfter(response.headers.get('retry-after'), now());
          return { ...metadata(), kind: 'rate_limited', httpStatus: 429, retryAfterSeconds };
        }

        if (redirectStatuses.has(httpStatus)) {
          void response.body?.cancel().catch(() => {});
          const location = response.headers.get('location');
          const next = location && URL.canParse(location, sourceUrl) ? new URL(location, sourceUrl) : null;
          if (next && sourceUrls.length <= maxRedirects && !sourceUrls.includes(next.href) && options.canRedirectTo?.(next)) {
            controller.signal.throwIfAborted();
            sourceUrl = next.href;
            continue;
          }
          return { ...metadata(), kind: 'redirect', httpStatus, location };
        }

        const body = await readBody(response, controller.signal);
        try {
          const data: unknown = JSON.parse(body);
          return { ...metadata(), kind: 'json', httpStatus, headers: response.headers, data };
        } catch {
          return { ...metadata(), kind: 'invalid_json', httpStatus, headers: response.headers, emptyBody: body === '' };
        }
      }
    } catch {
      const kind = controller.signal.aborted ? 'timeout' : 'network_error';
      return { ...metadata(), kind, httpStatus };
    } finally {
      clearTimeout(timeout);
    }
  }

  async function requestJson(sourceUrl: string, options: RequestOptions = {}): Promise<JsonRequestResult> {
    const sourceUrls: string[] = [];
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await limit(() => fetchJson(sourceUrl, options));
      sourceUrls.push(...result.sourceUrls);
      const retryAfter = result.kind === 'json' || result.kind === 'invalid_json'
        ? parseRetryAfter(result.headers.get('retry-after'), now()) : undefined;
      const temporaryStatus = [502, 503, 504].includes(result.httpStatus ?? 0);
      const delay = result.kind === 'network_error' || temporaryStatus
        ? retryAfter === undefined ? retryDelayMs : retryAfter <= 1 ? Math.max(retryDelayMs, retryAfter * 1_000) : null
        : null;
      if (attempt === 1 || delay === null) {
        if (result.kind === 'network_error' || result.kind === 'timeout' || temporaryStatus || result.kind === 'rate_limited') {
          console.warn(JSON.stringify({ event: 'registry_request_failure', kind: result.kind,
            httpStatus: result.httpStatus, attempts: attempt + 1 }));
        }
        return { ...result, sourceUrls };
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    throw new Error('Unreachable retry state');
  }

  return { now, runLimited: limit, requestJson };
}
