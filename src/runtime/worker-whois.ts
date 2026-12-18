import type { WhoisQuery } from '../core/providers/whois.js';
import { normalizeDomain } from '../core/validation.js';

interface WhoisSocket {
  opened: Promise<unknown>;
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
  close(): Promise<void>;
}

type Connect = (address: { hostname: string; port: number }, options: { allowHalfOpen: boolean }) => WhoisSocket;

interface QueryOptions {
  timeoutMs?: number;
  maxBytes?: number;
}

export function createWorkersWhoisQuery(connect: Connect,
  { timeoutMs = 5_000, maxBytes = 64 * 1_024 }: QueryOptions = {}): WhoisQuery {
  return async (host, domain) => {
    if (normalizeDomain(domain) !== domain) throw new Error('Expected a normalized ASCII domain');
    const socket = connect({ hostname: host, port: 43 }, { allowHalfOpen: true });
    let rejectTimeout: (reason: Error) => void = () => {};
    const deadline = new Promise<never>((_resolve, reject) => { rejectTimeout = reject; });
    const timer = setTimeout(() => rejectTimeout(new Error('WHOIS request timed out')), timeoutMs);
    const withinDeadline = <T>(operation: Promise<T>) => Promise.race([operation, deadline]);
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    let writer: WritableStreamDefaultWriter<Uint8Array> | undefined;
    try {
      await withinDeadline(socket.opened);
      writer = socket.writable.getWriter();
      await withinDeadline(writer.write(new TextEncoder().encode(`${domain}\r\n`)));
      writer.releaseLock();
      writer = undefined;
      reader = socket.readable.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await withinDeadline(reader.read());
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) throw new Error('WHOIS reply is too large');
        chunks.push(value);
      }
      const reply = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { reply.set(chunk, offset); offset += chunk.byteLength; }
      return new TextDecoder().decode(reply);
    } finally {
      clearTimeout(timer);
      try { reader?.releaseLock(); } catch {}
      try { writer?.releaseLock(); } catch {}
      await socket.close().catch(() => {});
    }
  };
}
