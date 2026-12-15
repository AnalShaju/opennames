import { createConnection } from 'node:net';
import { createIeWhoisProvider, type WhoisProvider, type WhoisQuery } from '../core/providers/whois.js';
import { normalizeDomain } from '../core/validation.js';

interface QueryOptions {
  port?: number;
  timeoutMs?: number;
  maxBytes?: number;
}

export function createNodeWhoisQuery({ port = 43, timeoutMs = 5_000, maxBytes = 64 * 1_024 }: QueryOptions = {}): WhoisQuery {
  return async (host, domain) => {
    if (normalizeDomain(domain) !== domain) throw new Error('Expected a normalized ASCII domain');

    return new Promise<string>((resolve, reject) => {
      const socket = createConnection({ host, port });
      const chunks: Buffer[] = [];
      let bytes = 0;
      const deadline = setTimeout(() => socket.destroy(new Error('WHOIS request timed out')), timeoutMs);

      socket.once('connect', () => socket.write(`${domain}\r\n`));
      socket.on('data', (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > maxBytes) {
          socket.destroy(new Error('WHOIS reply is too large'));
          return;
        }
        chunks.push(chunk);
      });
      socket.once('error', reject);
      socket.once('end', () => {
        clearTimeout(deadline);
        resolve(Buffer.concat(chunks, bytes).toString('utf8'));
        socket.destroy();
      });
      socket.once('close', () => {
        clearTimeout(deadline);
        reject(new Error('WHOIS connection closed before the reply completed'));
      });
    });
  };
}

export function createNodeWhoisProvider(): WhoisProvider {
  return createIeWhoisProvider(createNodeWhoisQuery());
}
