import { RetryingFetcher } from '../../../src/fetcher/concrete/RetryingFetcher';
import { RawHttpError } from '../../../src/fetcher/concrete/RawHttpError';
import {
  DEFAULT_RETRY_OPTIONS,
  resolveRetryOptions,
} from '../../../src/fetcher/concrete/RetryOptions';
import {
  BggApiError,
  BggAuthError,
  BggNetworkError,
  BggTimeoutError,
  BggRateLimitError,
  BggValidationError,
} from '../../../src/errors';
import { IFetcher } from '../../../src/fetcher/interface';
import type { RequestOptions } from '../../../src/client/dto/RequestOptions';

class StubFetcher implements IFetcher<string, string> {
  results: Array<() => Promise<string>> = [];
  calls = 0;
  options: RequestOptions[] = [];
  async doFetch(_q: string, options: RequestOptions): Promise<string> {
    const next = this.results[this.calls];
    this.calls++;
    this.options.push(options);
    if (!next) throw new Error('StubFetcher exhausted');
    return next();
  }
}

function rawErr(status: number, retryAfterMs?: number) {
  return () => Promise.reject(new RawHttpError(status, 'https://x', retryAfterMs, undefined));
}
function ok(body: string) {
  return () => Promise.resolve(body);
}

/**
 * Jest 27 does not have runAllTimersAsync / advanceTimersByTimeAsync.
 * This helper interleaves timer advancement with promise queue flushes
 * so that async chains depending on setTimeout can progress.
 */
async function runAllTimersAndFlush(): Promise<void> {
  // Repeat until no more timers to run (up to a safety limit).
  for (let i = 0; i < 50; i++) {
    jest.runAllTimers();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  }
}

async function advanceTimersByTimeAndFlush(ms: number): Promise<void> {
  jest.advanceTimersByTime(ms);
  // Flush the microtask queue multiple times to let promise chains resolve.
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

describe('RetryingFetcher', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns inner result on success without delaying', async () => {
    const inner = new StubFetcher();
    inner.results = [ok('<x/>')];
    const r = new RetryingFetcher(inner, DEFAULT_RETRY_OPTIONS);
    await expect(r.doFetch('https://x', {})).resolves.toBe('<x/>');
    expect(inner.calls).toBe(1);
  });

  it('retries on 202 then succeeds', async () => {
    const inner = new StubFetcher();
    inner.results = [rawErr(202), rawErr(202), ok('<x/>')];
    const r = new RetryingFetcher(inner, DEFAULT_RETRY_OPTIONS);
    const p = r.doFetch('https://x', {});
    await runAllTimersAndFlush();
    await expect(p).resolves.toBe('<x/>');
    expect(inner.calls).toBe(3);
  });

  it('throws BggTimeoutError after queued.maxAttempts on persistent 202', async () => {
    const inner = new StubFetcher();
    const opts = resolveRetryOptions({ queued: { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 20 } });
    inner.results = Array.from({ length: 10 }, () => rawErr(202));
    const r = new RetryingFetcher(inner, opts);
    const p = r.doFetch('https://x', {});
    await runAllTimersAndFlush();
    await expect(p).rejects.toBeInstanceOf(BggTimeoutError);
    // Initial attempt + maxAttempts (3) retries = 4 calls.
    expect(inner.calls).toBe(4);
  });

  it('throws BggRateLimitError on 429 exhaustion, preserving statusCode', async () => {
    const inner = new StubFetcher();
    const opts = resolveRetryOptions({ rateLimited: { maxAttempts: 2, baseDelayMs: 10, maxDelayMs: 20 } });
    inner.results = Array.from({ length: 10 }, () => rawErr(429));
    const r = new RetryingFetcher(inner, opts);
    const p = r.doFetch('https://x', {});
    await runAllTimersAndFlush();
    try {
      await p;
      fail('expected BggRateLimitError');
    } catch (err) {
      expect(err).toBeInstanceOf(BggRateLimitError);
      expect((err as BggRateLimitError).statusCode).toBe(429);
      expect((err as BggRateLimitError).attempts).toBe(2);
    }
  });

  it('throws BggRateLimitError(503) on 503 exhaustion', async () => {
    const inner = new StubFetcher();
    const opts = resolveRetryOptions({ rateLimited: { maxAttempts: 1, baseDelayMs: 10, maxDelayMs: 20 } });
    inner.results = [rawErr(503), rawErr(503)];
    const r = new RetryingFetcher(inner, opts);
    const p = r.doFetch('https://x', {});
    await runAllTimersAndFlush();
    try {
      await p;
      fail('expected BggRateLimitError');
    } catch (err) {
      expect(err).toBeInstanceOf(BggRateLimitError);
      expect((err as BggRateLimitError).statusCode).toBe(503);
    }
  });

  it('does NOT retry 404 — throws BggApiError immediately', async () => {
    const inner = new StubFetcher();
    inner.results = [rawErr(404)];
    const r = new RetryingFetcher(inner, DEFAULT_RETRY_OPTIONS);
    await expect(r.doFetch('https://x', {})).rejects.toBeInstanceOf(BggApiError);
    expect(inner.calls).toBe(1);
  });

  it('retries other 5xx (e.g., 502) under serverError bucket then throws BggApiError', async () => {
    const inner = new StubFetcher();
    const opts = resolveRetryOptions({ serverError: { maxAttempts: 2, baseDelayMs: 10, maxDelayMs: 20 } });
    inner.results = [rawErr(502), rawErr(502), rawErr(502)];
    const r = new RetryingFetcher(inner, opts);
    const p = r.doFetch('https://x', {});
    await runAllTimersAndFlush();
    await expect(p).rejects.toBeInstanceOf(BggApiError);
    expect(inner.calls).toBe(3);
  });

  it('honors retryAfterMs from RawHttpError when larger than backoff delay', async () => {
    const inner = new StubFetcher();
    inner.results = [rawErr(429, 5000), ok('<x/>')];
    const opts = resolveRetryOptions({ rateLimited: { baseDelayMs: 100, maxDelayMs: 200, maxAttempts: 5 } });
    const r = new RetryingFetcher(inner, opts);
    const p = r.doFetch('https://x', {});
    // Flush microtasks so the first rejection propagates through the catch block
    // and the delay(5000) setTimeout gets registered with fake timers.
    for (let i = 0; i < 10; i++) await Promise.resolve();
    // Less than retryAfterMs — must still be waiting.
    await advanceTimersByTimeAndFlush(4000);
    expect(inner.calls).toBe(1);
    await advanceTimersByTimeAndFlush(2000);
    await expect(p).resolves.toBe('<x/>');
    expect(inner.calls).toBe(2);
  });

  it('classifies BggNetworkError thrown by inner fetcher as networkError and retries', async () => {
    const inner = new StubFetcher();
    const opts = resolveRetryOptions({ networkError: { maxAttempts: 2, baseDelayMs: 10, maxDelayMs: 20 } });
    inner.results = [
      () => Promise.reject(new BggNetworkError('https://x', new Error('ENETUNREACH'))),
      () => Promise.reject(new BggNetworkError('https://x', new Error('ENETUNREACH'))),
      ok('<x/>'),
    ];
    const r = new RetryingFetcher(inner, opts);
    const p = r.doFetch('https://x', {});
    await runAllTimersAndFlush();
    await expect(p).resolves.toBe('<x/>');
    expect(inner.calls).toBe(3);
  });

  it('re-throws the last network error after networkError exhaustion', async () => {
    const inner = new StubFetcher();
    const opts = resolveRetryOptions({ networkError: { maxAttempts: 1, baseDelayMs: 10, maxDelayMs: 20 } });
    inner.results = [
      () => Promise.reject(new BggNetworkError('https://x', new Error('ENETUNREACH'))),
      () => Promise.reject(new BggNetworkError('https://x', new Error('ENETUNREACH'))),
    ];
    const r = new RetryingFetcher(inner, opts);
    const p = r.doFetch('https://x', {});
    await runAllTimersAndFlush();
    await expect(p).rejects.toBeInstanceOf(BggNetworkError);
    await expect(p).rejects.toThrow('ENETUNREACH');
    expect(inner.calls).toBe(2);
  });

  it('passes the per-call options to the inner fetcher on every attempt', async () => {
    const inner = new StubFetcher();
    const opts = resolveRetryOptions({ queued: { maxAttempts: 1, baseDelayMs: 10, maxDelayMs: 20 } });
    inner.results = [rawErr(202), ok('<x/>')];
    const callOptions: RequestOptions = { apiKey: 'per-call', timeoutMs: 5 };
    const r = new RetryingFetcher(inner, opts);
    const p = r.doFetch('https://x', callOptions);
    await runAllTimersAndFlush();
    await expect(p).resolves.toBe('<x/>');
    expect(inner.options).toEqual([callOptions, callOptions]);
  });

  it.each([
    ['BggAuthError', () => new BggAuthError('https://x', 'missing-token')],
    ['BggValidationError', () => new BggValidationError('thing', 'bad id')],
  ])('rethrows %s at once without retrying', async (_name, make) => {
    const inner = new StubFetcher();
    const error = make();
    inner.results = [() => Promise.reject(error), ok('<x/>')];
    const r = new RetryingFetcher(inner, DEFAULT_RETRY_OPTIONS);
    await expect(r.doFetch('https://x', {})).rejects.toBe(error);
    expect(inner.calls).toBe(1);
  });
});
