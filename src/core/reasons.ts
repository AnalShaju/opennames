import type { HttpContext } from './http.js';

type RegistryResponse = Awaited<ReturnType<HttpContext['requestJson']>>;

export const domainNotFound = 'No registration record found; this does not confirm the domain can be registered';
export const packageNotFound = 'No registration record found; this does not confirm the name can be published';

export function failureReason(response: RegistryResponse, service: string): string {
  if (response.kind === 'rate_limited') return `${service} rate limited the request`;
  if (response.kind === 'timeout') return `${service} did not respond in time`;
  if (response.kind === 'network_error') return `${service} could not be reached`;
  if (response.kind === 'redirect') return `${service} sent a redirect that was not followed`;
  if (response.httpStatus === 404) return `${service} returned an unrecognized HTTP 404`;
  if (response.httpStatus !== 200) return `${service} returned HTTP ${response.httpStatus}`;
  if (response.kind === 'invalid_json') return `${service} returned an empty or malformed response`;
  return `${service} returned a record that could not be verified`;
}
