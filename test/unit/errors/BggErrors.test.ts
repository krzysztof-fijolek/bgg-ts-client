import { BggApiError, BggParseError, BggClientError, BggQueuedError, BggRateLimitError } from '../../../src/errors';

describe('BggErrors', () => {
    describe('BggApiError', () => {
        it('should contain status code and url', () => {
            const error = new BggApiError(404, 'https://boardgamegeek.com/xmlapi2/thing?id=999999');
            expect(error.name).toBe('BggApiError');
            expect(error.statusCode).toBe(404);
            expect(error.url).toContain('thing?id=999999');
            expect(error.message).toContain('404');
            expect(error instanceof Error).toBe(true);
        });

        it('should use custom message when provided', () => {
            const error = new BggApiError(500, 'https://example.com', 'Server error');
            expect(error.message).toBe('Server error');
        });
    });

    describe('BggParseError', () => {
        it('should contain error message', () => {
            const error = new BggParseError('Invalid XML');
            expect(error.name).toBe('BggParseError');
            expect(error.message).toBe('Invalid XML');
            expect(error instanceof Error).toBe(true);
        });

        it('should truncate raw data to 500 chars', () => {
            const longData = 'x'.repeat(1000);
            const error = new BggParseError('Parse failed', longData);
            expect(error.bodyPreview!.length).toBe(500);
        });
    });

    describe('BggClientError', () => {
        it('should contain endpoint name', () => {
            const error = new BggClientError('thing');
            expect(error.name).toBe('BggClientError');
            expect(error.endpoint).toBe('thing');
            expect(error instanceof Error).toBe(true);
        });

        it('should wrap cause error', () => {
            const cause = new Error('network failed');
            const error = new BggClientError('collection', cause);
            expect(error.cause).toBe(cause);
            expect(error.message).toContain('network failed');
            expect(error.message).toContain('collection');
        });
    });
});

describe('BggQueuedError', () => {
  it('extends BggApiError with status 202 and exposes attempts/url', () => {
    const err = new BggQueuedError('https://example.com/q', 8);
    expect(err).toBeInstanceOf(BggApiError);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('BggQueuedError');
    expect(err.statusCode).toBe(202);
    expect(err.url).toBe('https://example.com/q');
    expect(err.attempts).toBe(8);
    expect(err.message).toMatch(/8/);
  });
});

describe('BggRateLimitError', () => {
  it('extends BggApiError, preserves status, exposes retryAfter (ms) and attempts', () => {
    const err = new BggRateLimitError(429, 'https://example.com/q', 5000, 4);
    expect(err).toBeInstanceOf(BggApiError);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('BggRateLimitError');
    expect(err.statusCode).toBe(429);
    expect(err.url).toBe('https://example.com/q');
    expect(err.retryAfter).toBe(5000);
    expect(err.attempts).toBe(4);
  });

  it('accepts undefined retryAfter when no header was sent', () => {
    const err = new BggRateLimitError(503, 'https://example.com/q', undefined, 5);
    expect(err.retryAfter).toBeUndefined();
    expect(err.statusCode).toBe(503);
  });
});
