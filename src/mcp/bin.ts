import { createEngine } from '../core/index.js';
import { createNodeWhoisProvider } from '../runtime/node-whois.js';
import { serverConfig } from './config.js';
import { createMcpServer } from './http.js';

const config = serverConfig(process.env);
const engine = createEngine({ whois: config.whois ? createNodeWhoisProvider() : undefined });
const server = createMcpServer(engine, config);
server.listen(config.port, config.host, () => {
  console.log('OpenNames listening for', config.endpoint.href);
});

function shutdown() {
  server.close();
  setTimeout(() => server.closeAllConnections(), 30_000).unref();
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
