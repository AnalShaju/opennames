import { isIP } from 'node:net';

export function endpointUrl(value: string | undefined): URL {
  const url = value && URL.canParse(value) ? new URL(value) : null;
  if (!url || url.protocol !== 'https:' || url.pathname !== '/mcp' || url.href !== url.origin + '/mcp') {
    throw new Error('Set MCP_URL to an HTTPS URL ending in /mcp without credentials, query or fragment');
  }
  return url;
}

export function serverConfig(env: NodeJS.ProcessEnv) {
  const endpoint = endpointUrl(env.MCP_URL);
  const host = env.HOST ?? '127.0.0.1';
  const port = Number(env.PORT ?? '3000');
  const proxyIp = env.TRUSTED_PROXY_IP;
  if (!isIP(host)) throw new Error('HOST must be a bind IP address');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  if (proxyIp !== undefined && !isIP(proxyIp)) throw new Error('TRUSTED_PROXY_IP must be one IP address');
  if (!['true', 'false'].includes(env.WHOIS_IE ?? 'false')) throw new Error('WHOIS_IE must be true or false');
  return { endpoint, host, port, proxyIp, whois: env.WHOIS_IE === 'true' };
}
