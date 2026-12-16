import { IFetcher } from '../interface';
import type { RequestOptions } from '../../client/dto/RequestOptions';
import type { Limiter } from './IntervalLimiter';
import { linkSignals } from './abort';

export interface ThrottlingFetcherConfig {
  /** Client-wide cancellation; a queued call also leaves the queue when it aborts. */
  signal?: AbortSignal;
}

/**
 * Waits for a slot from the limiter before each attempt. A release function
 * from `acquire` is called once the attempt settles, failed or not.
 * Internal: composed as `RetryingFetcher(ThrottlingFetcher(TextFetcher))`, so
 * every attempt is throttled, retries included.
 */
export class ThrottlingFetcher implements IFetcher<string, string> {
  readonly baseUrl: string | undefined;
  private readonly signal: AbortSignal | undefined;

  constructor(
    private readonly inner: IFetcher<string, string>,
    private readonly limiter: Limiter,
    config: ThrottlingFetcherConfig = {},
  ) {
    this.baseUrl = inner.baseUrl;
    this.signal = config.signal;
  }

  async doFetch(query: string, options: RequestOptions): Promise<string> {
    const linked = linkSignals([options.signal, this.signal]);
    let release: void | (() => void);
    try {
      release = await this.limiter.acquire(linked.signal);
    } finally {
      linked.dispose();
    }
    try {
      return await this.inner.doFetch(query, options);
    } finally {
      if (typeof release === 'function') release();
    }
  }
}
