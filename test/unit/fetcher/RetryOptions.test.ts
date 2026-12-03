import {
  DEFAULT_RETRY_OPTIONS,
  resolveRetryOptions,
} from '../../../src/fetcher/concrete/RetryOptions';

describe('resolveRetryOptions', () => {
  it('returns full defaults when input is undefined', () => {
    const r = resolveRetryOptions(undefined);
    expect(r).toEqual(DEFAULT_RETRY_OPTIONS);
  });

  it('returns full defaults when input is empty object', () => {
    const r = resolveRetryOptions({});
    expect(r).toEqual(DEFAULT_RETRY_OPTIONS);
  });

  it('overrides only specified fields, deep-merges per bucket', () => {
    const r = resolveRetryOptions({
      queued: { maxAttempts: 12 },
      rateLimited: { maxDelayMs: 60000 },
    });
    expect(r.queued.maxAttempts).toBe(12);
    expect(r.queued.baseDelayMs).toBe(DEFAULT_RETRY_OPTIONS.queued.baseDelayMs);
    expect(r.queued.maxDelayMs).toBe(DEFAULT_RETRY_OPTIONS.queued.maxDelayMs);
    expect(r.rateLimited.maxDelayMs).toBe(60000);
    expect(r.rateLimited.maxAttempts).toBe(DEFAULT_RETRY_OPTIONS.rateLimited.maxAttempts);
    expect(r.serverError).toEqual(DEFAULT_RETRY_OPTIONS.serverError);
    expect(r.networkError).toEqual(DEFAULT_RETRY_OPTIONS.networkError);
  });

  it('carries the top-level maxRetryAfterMs, default 60 000', () => {
    expect(resolveRetryOptions(undefined).maxRetryAfterMs).toBe(60000);
    expect(resolveRetryOptions({ maxRetryAfterMs: 200000 }).maxRetryAfterMs).toBe(200000);
  });
});
