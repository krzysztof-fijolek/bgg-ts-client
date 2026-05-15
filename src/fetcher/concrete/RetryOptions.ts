export interface RetryPolicy {
  baseDelayMs: number;
  maxDelayMs: number;
  maxAttempts: number;
}

export interface RetryOptions {
  queued?: Partial<RetryPolicy>;
  rateLimited?: Partial<RetryPolicy>;
  serverError?: Partial<RetryPolicy>;
  networkError?: Partial<RetryPolicy>;
}

export interface ResolvedRetryOptions {
  queued: RetryPolicy;
  rateLimited: RetryPolicy;
  serverError: RetryPolicy;
  networkError: RetryPolicy;
}

export const DEFAULT_RETRY_OPTIONS: ResolvedRetryOptions = {
  queued:       { baseDelayMs: 2000, maxDelayMs: 30000, maxAttempts: 8 },
  rateLimited:  { baseDelayMs: 2000, maxDelayMs: 30000, maxAttempts: 5 },
  serverError:  { baseDelayMs: 1000, maxDelayMs: 10000, maxAttempts: 3 },
  networkError: { baseDelayMs: 1000, maxDelayMs: 10000, maxAttempts: 3 },
};

export function resolveRetryOptions(input: RetryOptions | undefined): ResolvedRetryOptions {
  return {
    queued:       { ...DEFAULT_RETRY_OPTIONS.queued,       ...(input?.queued       ?? {}) },
    rateLimited:  { ...DEFAULT_RETRY_OPTIONS.rateLimited,  ...(input?.rateLimited  ?? {}) },
    serverError:  { ...DEFAULT_RETRY_OPTIONS.serverError,  ...(input?.serverError  ?? {}) },
    networkError: { ...DEFAULT_RETRY_OPTIONS.networkError, ...(input?.networkError ?? {}) },
  };
}
