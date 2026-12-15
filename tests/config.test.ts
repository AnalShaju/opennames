import { expect, it } from 'vitest';
import { endpointUrl, serverConfig } from '../src/mcp/config.js';

it.each(['', 'http://example.org/mcp', 'https://user:pass@example.org/mcp',
  'https://example.org/', 'https://example.org/mcp?key=token', 'https://example.org/mcp#app',
  'https://example.org/mcp/', 'not a url'])('rejects an unsafe or ambiguous endpoint %s', value => {
  expect(() => endpointUrl(value)).toThrow(/MCP_URL/);
});

it('requires a public URL before starting and validates operator settings', () => {
  const env = { MCP_URL: 'https://mcp.example.org/mcp' };
  expect(() => serverConfig({})).toThrow(/MCP_URL/);
  for (const bad of [{ PORT: '0' }, { PORT: 'abc' }, { TRUSTED_PROXY_IP: '*' }, { WHOIS_IE: 'yes' }]) {
    expect(() => serverConfig({ ...env, ...bad })).toThrow();
  }
  expect(serverConfig(env)).toMatchObject({ host: '127.0.0.1', port: 3000, whois: false });
  expect(serverConfig({ ...env, HOST: '0.0.0.0', PORT: '8080', WHOIS_IE: 'true' }))
    .toMatchObject({ host: '0.0.0.0', port: 8080, whois: true });
});
