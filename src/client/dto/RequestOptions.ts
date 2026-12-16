/** Per-call options, accepted as the second argument of every `query`. */
export interface RequestOptions {
  /** Overrides the client key for this call only. A blank value counts as absent. */
  apiKey?: string;
  /** Overrides the client cookie for this call only. Turns the cache off for this call. */
  cookie?: string;
  /** Cancels this call. It rejects with `kind 'aborted'`. */
  signal?: AbortSignal;
  /** Per-attempt timeout in ms; overrides the client value. `0` disables it. */
  timeoutMs?: number;
  /** `false` skips the cache entirely (no read, no write). `true` does nothing when no cache is configured. */
  cache?: boolean;
}

/**
 * Options of `queryWithProgress` in its final 1.0 shape (contract §1.4).
 * Referenced by `BatchEndpointClient`; the progress clients adopt it in Task 4b.
 */
export interface ProgressOptions extends RequestOptions {
  /** Ids per request. Defaults to the endpoint limit, which is also the maximum; larger values are capped. */
  limit?: number;
}

/**
 * Options of `iterate`/`queryAll` (contract §1.4). Referenced by
 * `PagedEndpointClient`; implemented in Task 10.
 */
export interface IterateOptions extends RequestOptions {
  /** Stop after this many pages. No limit by default. */
  maxPages?: number;
}
