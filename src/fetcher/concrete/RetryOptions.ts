export interface RetryPolicy {
  baseDelayMs: number;
  maxDelayMs: number;
  maxAttempts: number;
}

export interface RetryOptions {
  /** HTTP 202 (BGG queued the request). */
  queued?: Partial<RetryPolicy>;
  /** HTTP 429 and 503. */
  rateLimited?: Partial<RetryPolicy>;
  /** Any other 5xx. */
  serverError?: Partial<RetryPolicy>;
  /** BggNetworkError and per-attempt timeouts. */
  networkError?: Partial<RetryPolicy>;
  /** A Retry-After above this rejects at once with BggRateLimitError instead of sleeping. Default 60_000. */
  maxRetryAfterMs?: number;
}

export interface ResolvedRetryOptions {
  queued: RetryPolicy;
  rateLimited: RetryPolicy;
  serverError: RetryPolicy;
  networkError: RetryPolicy;
  maxRetryAfterMs: number;
}

export const DEFAULT_RETRY_OPTIONS: ResolvedRetryOptions = {
  queued:       { baseDelayMs: 2000, maxDelayMs: 30000, maxAttempts: 8 },
  rateLimited:  { baseDelayMs: 2000, maxDelayMs: 30000, maxAttempts: 5 },
  serverError:  { baseDelayMs: 1000, maxDelayMs: 10000, maxAttempts: 3 },
  networkError: { baseDelayMs: 1000, maxDelayMs: 10000, maxAttempts: 3 },
  maxRetryAfterMs: 60000,
};

/**
 * Each bucket field falls back to its default when omitted or `undefined`:
 * a spread would let `{ maxAttempts: undefined }` replace the default and
 * retry forever. BggClient has already checked the values' types.
 */
export function resolveRetryOptions(input: RetryOptions | undefined): ResolvedRetryOptions {
  return {
    queued:       mergePolicy(DEFAULT_RETRY_OPTIONS.queued,       input?.queued),
    rateLimited:  mergePolicy(DEFAULT_RETRY_OPTIONS.rateLimited,  input?.rateLimited),
    serverError:  mergePolicy(DEFAULT_RETRY_OPTIONS.serverError,  input?.serverError),
    networkError: mergePolicy(DEFAULT_RETRY_OPTIONS.networkError, input?.networkError),
    maxRetryAfterMs: input?.maxRetryAfterMs ?? DEFAULT_RETRY_OPTIONS.maxRetryAfterMs,
  };
}

function mergePolicy(defaults: RetryPolicy, override: Partial<RetryPolicy> | undefined): RetryPolicy {
  return {
    baseDelayMs: override?.baseDelayMs ?? defaults.baseDelayMs,
    maxDelayMs: override?.maxDelayMs ?? defaults.maxDelayMs,
    maxAttempts: override?.maxAttempts ?? defaults.maxAttempts,
  };
}
