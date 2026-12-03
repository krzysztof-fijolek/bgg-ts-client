import type { IFetcher } from '../interface';
import type { RequestOptions } from '../../client/dto/RequestOptions';
import type { CacheAdapter } from '../../cache/CacheAdapter';
import { XMLParser } from 'fast-xml-parser';
import { sniffBody } from '../../responseparser/sniffBody';
import { CONTROL_CHARS } from '../../responseparser/controlChars';
import { abortReason, linkSignals } from './abort';

export interface CachingFetcherConfig {
  adapter: CacheAdapter;
  ttlMs: number;
  key: (url: string) => string;
  /** The client-wide cookie. When set, nothing is read from or written to the cache. */
  cookie?: string;
  /** Client-wide cancellation; it also cuts short a pending cache read. */
  signal?: AbortSignal;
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
 * - A slow adapter never holds a call hostage. A pending read is raced against
 *   the per-call and client signals, so an abort rejects at once with the
 *   signal's reason (BaseBggClient.guard makes it kind 'aborted'). A write is
 *   fire-and-forget: the response returns without waiting for it.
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

    const hit = await this.read(key, options.signal);
    if (hit !== undefined) return hit;

    const body = await this.inner.doFetch(url, options);
    if (this.config.ttlMs > 0 && isCacheable(body)) {
      // Not awaited: write() never rejects, and a slow store must not delay the body.
      void this.write(key, body);
    }
    return body;
  }

  /**
   * The cached body, or undefined on a miss, an expired or foreign entry, or an
   * adapter error. Rejects with the abort reason if either signal aborts first.
   */
  private async read(key: string, callSignal: AbortSignal | undefined): Promise<string | undefined> {
    let pending: Promise<unknown>;
    try {
      pending = Promise.resolve(this.config.adapter.getItem(key)).catch(() => null);
    } catch {
      return undefined;
    }
    const linked = linkSignals([callSignal, this.config.signal]);
    try {
      const stored = await untilAborted(pending, linked.signal);
      return isLiveEntry(stored) ? stored.body : undefined;
    } finally {
      linked.dispose();
    }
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

/** Settles with `promise` (which must never reject), or rejects with the abort reason as soon as `signal` aborts. */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortReason(signal));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortReason(signal));
    signal.addEventListener('abort', onAbort, { once: true });
    void promise.then((value) => {
      signal.removeEventListener('abort', onAbort);
      resolve(value);
    });
  });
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

const probe = new XMLParser({ ignoreAttributes: false });

/** Only well-formed XML that the response parser will accept is stored; anything else would be replayed as a failure for the whole TTL. */
function isCacheable(body: string): boolean {
  if (sniffBody(body) !== 'xml' || ERROR_BODY.test(body)) return false;
  try {
    const parsed = probe.parse(body.replace(CONTROL_CHARS, ''), true);
    return !(parsed && typeof parsed === 'object' && 'html' in parsed);
  } catch {
    return false;
  }
}
