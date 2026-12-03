import type { IFetcher } from '../interface';
import type { RequestOptions } from '../../client/dto/RequestOptions';
import type { CacheAdapter } from '../../cache/CacheAdapter';
import { sniffBody } from '../../responseparser/sniffBody';

export interface CachingFetcherConfig {
  adapter: CacheAdapter;
  ttlMs: number;
  key: (url: string) => string;
  /** The client-wide cookie. When set, nothing is read from or written to the cache. */
  cookie?: string;
}

/** What the adapter holds for one URL. */
interface CacheEntry {
  v: 1;
  body: string;
  expiresAt: number;
}

/**
 * BGG's error documents: `<error ...>` or `<errors>`, optionally after an XML
 * declaration. A leading BOM cannot hide one: in JS, `\s` matches U+FEFF.
 */
const ERROR_BODY = /^\s*(<\?xml[^>]*>\s*)?<errors?[\s>]/i;

/**
 * Serves raw XML bodies from a CacheAdapter. Internal: composed outermost, as
 * `CachingFetcher(RetryingFetcher(ThrottlingFetcher(TextFetcher)))`, so a hit
 * costs no throttle slot and no retry.
 *
 * - The key comes from the URL alone. The per-call `apiKey` deliberately does
 *   not change it: BGG data is public per URL, and the token travels in a
 *   header, never in the URL. A key-less call to a BGG host never gets here:
 *   BaseBggClient rejects it before the fetcher chain.
 * - A cookie (client-wide or per call) or per-call `cache: false` skips the
 *   cache entirely: a cookie may unlock private data.
 * - Only XML bodies that are not BGG error documents are written. Failures
 *   (a 202, a 5xx, a network error) throw below and never reach the write.
 * - An adapter that throws or rejects never fails the request: a failed read
 *   falls through to the network, a failed write is ignored.
 */
export class CachingFetcher implements IFetcher<string, string> {
  readonly baseUrl: string | undefined;

  constructor(
    private readonly inner: IFetcher<string, string>,
    private readonly config: CachingFetcherConfig,
  ) {
    this.baseUrl = inner.baseUrl;
  }

  async doFetch(url: string, options: RequestOptions): Promise<string> {
    if (this.config.cookie !== undefined || options.cookie !== undefined || options.cache === false) {
      return this.inner.doFetch(url, options);
    }
    let key: string;
    try {
      key = this.config.key(url);
    } catch {
      return this.inner.doFetch(url, options);
    }

    const hit = await this.read(key);
    if (hit !== undefined) return hit;

    const body = await this.inner.doFetch(url, options);
    if (this.config.ttlMs > 0 && isCacheable(body)) {
      await this.write(key, body);
    }
    return body;
  }

  /** The cached body, or undefined on a miss, an expired or foreign entry, or an adapter error. */
  private async read(key: string): Promise<string | undefined> {
    let stored: unknown;
    try {
      stored = await this.config.adapter.getItem(key);
    } catch {
      return undefined;
    }
    return isLiveEntry(stored) ? stored.body : undefined;
  }

  private async write(key: string, body: string): Promise<void> {
    const { ttlMs, adapter } = this.config;
    const entry: CacheEntry = { v: 1, body, expiresAt: Date.now() + ttlMs };
    try {
      await adapter.setItem(key, entry, { ttl: Math.ceil(ttlMs / 1000) });
    } catch {
      // A cache that cannot store is the same as no cache.
    }
  }
}

function isLiveEntry(value: unknown): value is CacheEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Partial<CacheEntry>;
  return (
    entry.v === 1 &&
    typeof entry.body === 'string' &&
    typeof entry.expiresAt === 'number' &&
    Date.now() < entry.expiresAt
  );
}

function isCacheable(body: string): boolean {
  return sniffBody(body) === 'xml' && !ERROR_BODY.test(body);
}
