/**
 * Where cached response bodies live. Structurally compatible with unstorage's
 * `Storage`, so any unstorage driver (Redis, KV, fs, ...) can be passed as is.
 * Uses method syntax on purpose, for parameter bivariance.
 */
export interface CacheAdapter {
  getItem(key: string): Promise<unknown | null>;
  /** `ttl` is in SECONDS (the unstorage convention). Adapters may ignore it; the client checks expiry itself. */
  setItem(key: string, value: unknown, opts?: { ttl?: number }): Promise<void>;
  removeItem?(key: string): Promise<void>;
}

/** The `cache` client option. `{}` turns on a MemoryCache with a 1 h TTL. */
export interface CacheOptions {
  /** Default: `new MemoryCache()`. */
  adapter?: CacheAdapter;
  /** How long a body is served from the cache, in ms. Default 3_600_000. `0` stores nothing. */
  ttlMs?: number;
  /** Builds the cache key from the request URL. Default: `url => 'bgg:' + url`. */
  key?: (url: string) => string;
}
