import { IFetcher } from '../interface';
import type { RequestOptions } from '../../client/dto/RequestOptions';
import { RawHttpError } from './RawHttpError';
import { abortReason, firstAborted } from './abort';
import type { Limiter } from './IntervalLimiter';
import {
  ResolvedRetryOptions,
  RetryPolicy,
} from './RetryOptions';
import {
  BggApiError,
  BggAuthError,
  BggBlockedError,
  BggNetworkError,
  BggRateLimitError,
  BggQueuedError,
  BggRequestTimeoutError,
} from '../../errors';
import { MAX_TIMER_MS, normalizeBaseUrl } from '../../constants';

type Bucket = 'queued' | 'rateLimited' | 'serverError' | 'networkError';

export interface RetryingFetcherConfig {
  /** Client-wide cancellation; checked alongside the per-call signal. */
  signal?: AbortSignal;
  /** Told to pause before a rate-limited retry, so that queued requests back off too. */
  limiter?: Limiter;
}

/**
 * Retries transient failures of the inner fetcher, one budget per bucket:
 *
 * - 202 → `queued`; 429 and 503 → `rateLimited`; other 5xx → `serverError`;
 *   `BggNetworkError` and `BggRequestTimeoutError` → `networkError`.
 * - 401 → `BggAuthError('rejected')`, 403 → `BggBlockedError`, any other
 *   status → `BggApiError`, all at once.
 * - Any other error (a missing token, a validation error, a programming
 *   error) is rethrown unretried.
 * - An aborted call or client signal stops it at once with the signal's
 *   reason, before an attempt or during a back-off; `BaseBggClient.guard`
 *   turns that into `BggAbortError`.
 * - Before a rate-limited (429/503) retry it calls `limiter.pause(wait)`.
 */
export class RetryingFetcher implements IFetcher<string, string> {
  readonly baseUrl: string;
  private readonly signal: AbortSignal | undefined;
  private readonly limiter: Limiter | undefined;

  constructor(
    private readonly inner: IFetcher<string, string>,
    private readonly options: ResolvedRetryOptions,
    config: RetryingFetcherConfig = {},
  ) {
    this.baseUrl = normalizeBaseUrl(inner.baseUrl);
    this.signal = config.signal;
    this.limiter = config.limiter;
  }

  async doFetch(query: string, options: RequestOptions): Promise<string> {
    const signals = [options.signal, this.signal];
    const counts: Record<Bucket, number> = {
      queued: 0,
      rateLimited: 0,
      serverError: 0,
      networkError: 0,
    };

    while (true) {
      throwIfAborted(signals);
      try {
        return await this.inner.doFetch(query, options);
      } catch (err) {
        // Whatever the attempt failed with, an aborted call is over.
        throwIfAborted(signals);
        const bucket = this.classify(err);
        const policy = this.options[bucket];

        if (bucket === 'rateLimited') {
          const raw = err as RawHttpError;
          if (raw.retryAfterMs !== undefined && raw.retryAfterMs > this.options.maxRetryAfterMs) {
            throw new BggRateLimitError(raw.status, query, raw.retryAfterMs, counts[bucket]);
          }
        }
        if (counts[bucket] >= policy.maxAttempts) {
          throw this.exhaustionError(bucket, query, err, counts[bucket]);
        }

        const wait = this.computeDelay(policy, counts[bucket], err);
        counts[bucket]++;
        if (bucket === 'rateLimited') this.limiter?.pause?.(wait);
        await this.delay(wait, ...signals);
      }
    }
  }

  /** The retry bucket of `err`, or throws the error the caller sees when it is not retried. */
  private classify(err: unknown): Bucket {
    if (err instanceof RawHttpError) {
      if (err.status === 202) return 'queued';
      if (err.status === 429 || err.status === 503) return 'rateLimited';
      if (err.status >= 500) return 'serverError';
      if (err.status === 401) throw new BggAuthError(err.url, 'rejected');
      if (err.status === 403) throw new BggBlockedError(err.url, err.bodyPreview);
      throw httpError(err, err.url);
    }
    if (err instanceof BggNetworkError || err instanceof BggRequestTimeoutError) {
      return 'networkError';
    }
    // BggAuthError('missing-token'), BggValidationError, a parser or
    // programming error: retrying cannot change the outcome.
    throw err;
  }

  private exhaustionError(bucket: Bucket, url: string, err: unknown, attempts: number): unknown {
    if (bucket === 'queued') return new BggQueuedError(url, attempts);
    if (bucket === 'rateLimited') {
      const raw = err as RawHttpError;
      return new BggRateLimitError(raw.status, url, raw.retryAfterMs, attempts);
    }
    if (bucket === 'serverError') return httpError(err as RawHttpError, url);
    // networkError → re-throw the original error
    return err;
  }

  private computeDelay(policy: RetryPolicy, retryIndex: number, err: unknown): number {
    const exp = Math.min(policy.baseDelayMs * Math.pow(2, retryIndex), policy.maxDelayMs);
    const jitter = exp * (Math.random() * 0.5 - 0.25); // ±25%
    const backoff = Math.max(0, Math.round(exp + jitter));
    if (
      err instanceof RawHttpError &&
      err.retryAfterMs &&
      err.retryAfterMs > backoff &&
      // Only the rateLimited bucket rejects above the cap; elsewhere an
      // oversized Retry-After falls back to the back-off.
      err.retryAfterMs <= this.options.maxRetryAfterMs
    ) {
      return err.retryAfterMs;
    }
    return backoff;
  }

  /** Waits `ms`; rejects with the abort reason as soon as any of `signals` aborts. */
  delay(ms: number, ...signals: Array<AbortSignal | undefined>): Promise<void> {
    const sources = signals.filter((s): s is AbortSignal => !!s);
    return new Promise<void>((resolve, reject) => {
      const aborted = firstAborted(sources);
      if (aborted) {
        reject(abortReason(aborted));
        return;
      }
      const cleanup = () => {
        clearTimeout(timer);
        for (const source of sources) source.removeEventListener('abort', onAbort);
      };
      const onAbort = () => {
        cleanup();
        reject(abortReason(firstAborted(sources) as AbortSignal));
      };
      // A Retry-After beyond the timer limit (with maxRetryAfterMs raised) would otherwise fire after 1 ms.
      const timer = setTimeout(() => {
        cleanup();
        resolve();
      }, Math.min(ms, MAX_TIMER_MS));
      for (const source of sources) source.addEventListener('abort', onAbort, { once: true });
    });
  }
}

function throwIfAborted(signals: ReadonlyArray<AbortSignal | undefined>): void {
  const aborted = firstAborted(signals);
  if (aborted) throw abortReason(aborted);
}

/** The body goes to `bodyPreview` only: a status error's message is never the raw response. */
function httpError(raw: RawHttpError, url: string): BggApiError {
  return new BggApiError(raw.status, url, `HTTP ${raw.status} from BGG`, raw.bodyPreview);
}
