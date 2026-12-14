interface CacheOptions {
  ttlMs: number;
  maxEntries: number;
  now?: () => number;
}

export function createCache<Value>({ ttlMs, maxEntries, now = Date.now }: CacheOptions) {
  const entries = new Map<string, { value: Value; expiresAt: number }>();
  const inFlight = new Map<string, Promise<Value>>();

  function getOrLoad(key: string, load: () => Promise<Value>, canCache: (value: Value) => boolean): Promise<Value> {
    const entry = entries.get(key);
    if (entry && entry.expiresAt > now()) return Promise.resolve(entry.value);
    entries.delete(key);

    const pending = inFlight.get(key);
    if (pending) return pending;

    const request = Promise.resolve().then(load).then((value) => {
      if (canCache(value)) {
        entries.set(key, { value, expiresAt: now() + ttlMs });
        if (entries.size > maxEntries) {
          const oldest = entries.keys().next();
          if (!oldest.done) entries.delete(oldest.value);
        }
      }
      return value;
    }).finally(() => {
      inFlight.delete(key);
    });

    inFlight.set(key, request);
    return request;
  }

  return { getOrLoad };
}
