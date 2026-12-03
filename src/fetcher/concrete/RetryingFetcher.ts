import { IFetcher } from '../interface';
import type { RequestOptions } from '../../client/dto/RequestOptions';
import { RawHttpError } from './RawHttpError';
import {
  ResolvedRetryOptions,
  RetryPolicy,
} from './RetryOptions';
import {
  BggApiError,
  BggAuthError,
  BggRateLimitError,
  BggQueuedError,
  BggValidationError,
} from '../../errors';
import { normalizeBaseUrl } from '../../constants';

type Bucket = 'queued' | 'rateLimited' | 'serverError' | 'networkError';

export class RetryingFetcher implements IFetcher<string, string> {
  readonly baseUrl: string;

  constructor(
    private readonly inner: IFetcher<string, string>,
    private readonly options: ResolvedRetryOptions,
  ) {
    this.baseUrl = normalizeBaseUrl(inner.baseUrl);
  }

  async doFetch(query: string, options: RequestOptions): Promise<string> {
    const counts: Record<Bucket, number> = {
      queued: 0,
      rateLimited: 0,
      serverError: 0,
      networkError: 0,
    };

    while (true) {
      try {
        return await this.inner.doFetch(query, options);
      } catch (err) {
        // A missing or rejected token and a bad request fail the same way on
        // every attempt: never retry them.
        if (err instanceof BggAuthError || err instanceof BggValidationError) throw err;
        const bucket = this.classify(err);

        if (bucket === null) {
          // Non-retryable RawHttpError → public BggApiError immediately.
          const raw = err as RawHttpError;
          throw new BggApiError(raw.status, raw.url, raw.bodyPreview);
        }

        const policy = this.options[bucket];
        if (counts[bucket] >= policy.maxAttempts) {
          throw this.exhaustionError(bucket, query, err, counts[bucket]);
        }

        const wait = this.computeDelay(policy, counts[bucket], err);
        counts[bucket]++;
        await this.delay(wait);
      }
    }
  }

  private classify(err: unknown): Bucket | null {
    if (err instanceof RawHttpError) {
      if (err.status === 202) return 'queued';
      if (err.status === 429 || err.status === 503) return 'rateLimited';
      if (err.status >= 500) return 'serverError';
      return null;
    }
    return 'networkError';
  }

  private exhaustionError(bucket: Bucket, url: string, err: unknown, attempts: number): Error {
    if (bucket === 'queued') return new BggQueuedError(url, attempts);
    if (bucket === 'rateLimited') {
      const raw = err as RawHttpError;
      return new BggRateLimitError(raw.status, url, raw.retryAfterMs, attempts);
    }
    if (bucket === 'serverError') {
      const raw = err as RawHttpError;
      return new BggApiError(raw.status, url, raw.bodyPreview);
    }
    // networkError → re-throw the original error
    return err as Error;
  }

  private computeDelay(policy: RetryPolicy, retryIndex: number, err: unknown): number {
    const exp = Math.min(policy.baseDelayMs * Math.pow(2, retryIndex), policy.maxDelayMs);
    const jitter = exp * (Math.random() * 0.5 - 0.25); // ±25%
    const backoff = Math.max(0, Math.round(exp + jitter));
    if (err instanceof RawHttpError && err.retryAfterMs && err.retryAfterMs > backoff) {
      return err.retryAfterMs;
    }
    return backoff;
  }

  delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
