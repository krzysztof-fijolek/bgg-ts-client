import type { ParseOptions } from '../../responseparser';
import type { RetryOptions, FetchLike, Limiter, ThrottleOptions } from '../../fetcher';
import type { CacheOptions } from '../../cache';

export interface BggClientOptions {
  /**
   * BGG application token, sent as `Authorization: Bearer <apiKey>`. Can be
   * overridden per call. Required for BGG hosts: a call with no key resolved
   * rejects with `kind 'auth'` before any network call. A proxy host may omit
   * it, and then no Authorization header is sent. A blank value throws.
   */
  apiKey?: string;
  /** Sent as `Cookie` on every request — needed for private collections. Can be overridden per call. A request that carries a cookie is never cached. */
  cookie?: string;
  /** Retry policy overrides; the built-in defaults (see README, "Throttling, retries and rate limits") apply where omitted. */
  retry?: RetryOptions;
  /**
   * Root of XML API v2. Defaults to BGG_API_BASE_URL. Must be an absolute
   * http(s) URL with no query string, no fragment and no userinfo. Point it at
   * a proxy you control to use the client from a browser, where BGG's lack of
   * CORS headers blocks direct calls. Trailing slashes are dropped.
   */
  baseUrl?: string;
  /** Defaults to `globalThis.fetch`. */
  fetch?: FetchLike;
  /** Extra headers sent on every request. They cannot override Authorization, Cookie or User-Agent. */
  headers?: Record<string, string>;
  /** Defaults to `bgg-ts-client/<VERSION>` in server runtimes; never sent from browsers. `false` sends none. */
  userAgent?: string | false;
  /** Per-attempt timeout in ms. Default 30_000. `0` disables it. */
  timeoutMs?: number;
  /** Client-wide cancellation. Once it aborts, every later call rejects with kind 'aborted'. */
  signal?: AbortSignal;
  /**
   * Omitted: the shared process-wide default limiter for this baseUrl (500 ms).
   * A Limiter is used as given; it can be shared across clients.
   * `{ minIntervalMs }` creates a private limiter for this client. `false` disables throttling.
   */
  throttle?: ThrottleOptions | Limiter | false;
  /**
   * Off by default. `{}` turns on a MemoryCache with a 1 h TTL. Only XML bodies
   * are cached, keyed by URL; a request with a cookie bypasses the cache.
   */
  cache?: CacheOptions | false;
  /** Response parsing options. */
  parse?: ParseOptions;
}
