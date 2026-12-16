import { BggClient } from '../../../src/master';
import { RetryingFetcher } from '../../../src/fetcher/concrete/RetryingFetcher';
import { resolveRetryOptions } from '../../../src/fetcher/concrete/RetryOptions';
import {
    BggApiError,
    BggAuthError,
    BggBlockedError,
    BggClientError,
    BggNetworkError,
    BggRateLimitError,
    BggRequestTimeoutError,
    BggValidationError,
} from '../../../src/errors';
import type { IFetcher } from '../../../src/fetcher/interface';
import type { RequestOptions } from '../../../src/client/dto/RequestOptions';
import type { BggClientOptions } from '../../../src/client/dto/BggClientOptions';
import { EMPTY_HOT_XML, mockFetch, rejectionOf, response } from '../utils/fetchMock';
import type { FetchResponseLike } from '../../../src/fetcher';

const URL_ = 'https://boardgamegeek.com/xmlapi2/hot?type=boardgame';
const hot = { type: 'boardgame' as const };

const build = (options: BggClientOptions) =>
    BggClient.Create({ apiKey: 'k', timeoutMs: 0, throttle: false, ...options });

/** A fetch that answers the n-th call with `responses[n]` (the last one repeats). */
function sequence(...responses: FetchResponseLike[]) {
    let i = 0;
    return mockFetch(() => Promise.resolve(responses[Math.min(i++, responses.length - 1)]));
}

/** Flushes the microtask queue without advancing timers. */
async function flush(rounds = 20): Promise<void> {
    for (let i = 0; i < rounds; i++) await Promise.resolve();
}

/** Whether `promise` settled after a microtask flush; timers are not advanced. */
async function settledWithoutTimers(promise: Promise<unknown>): Promise<boolean> {
    let settled = false;
    promise.then(() => { settled = true; }, () => { settled = true; });
    await flush();
    return settled;
}

class StubFetcher implements IFetcher<string, string> {
    readonly baseUrl = 'https://boardgamegeek.com/xmlapi2';
    calls = 0;
    constructor(private readonly results: Array<() => Promise<string>>) {}
    async doFetch(_q: string, _o: RequestOptions): Promise<string> {
        const next = this.results[Math.min(this.calls, this.results.length - 1)];
        this.calls++;
        return next();
    }
}

describe('RetryingFetcher classification', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    describe('status classification', () => {
        it('401 → kind auth after one inner call', async () => {
            const fetch = sequence(response({ status: 401, body: 'Unauthorized' }), response());
            const err = await rejectionOf<BggClientError>(build({ fetch }).hot.query(hot));

            expect(err.kind).toBe('auth');
            expect(err.cause).toBeInstanceOf(BggAuthError);
            expect((err.cause as BggAuthError).reason).toBe('rejected');
            expect(fetch).toHaveBeenCalledTimes(1);
        });

        it('403 → kind blocked after one call, with no <html in the message', async () => {
            const page = '<html><body>Access denied by bot filter</body></html>';
            const fetch = sequence(response({ status: 403, body: page }), response());
            const err = await rejectionOf<BggClientError>(build({ fetch }).hot.query(hot));

            expect(err.kind).toBe('blocked');
            expect(err.cause).toBeInstanceOf(BggBlockedError);
            expect(err.message).not.toContain('<html');
            expect(err.cause?.message).not.toContain('<html');
            expect((err.cause as BggBlockedError).bodyPreview).toBe(page);
            expect(fetch).toHaveBeenCalledTimes(1);
        });

        it('auth error message never contains the token', async () => {
            const fetch = sequence(response({ status: 401, body: 'Invalid token: Bearer SECRET123' }));
            const err = await rejectionOf<BggClientError>(build({ apiKey: 'SECRET123', fetch }).hot.query(hot));

            expect(err.kind).toBe('auth');
            expect(err.message).not.toContain('SECRET123');
            expect(String(err.cause)).not.toContain('SECRET123');
        });

        it('other 4xx → BggApiError with a readable message and the body only in bodyPreview', async () => {
            const fetch = sequence(response({ status: 404, body: '<error>Not Found</error>' }));
            const err = await rejectionOf<BggClientError>(build({ fetch }).hot.query(hot));

            expect(err.kind).toBe('http');
            const cause = err.cause as BggApiError;
            expect(cause.message).toBe('HTTP 404 from BGG');
            expect(cause.bodyPreview).toBe('<error>Not Found</error>');
            expect(fetch).toHaveBeenCalledTimes(1);
        });

        it('5xx exhaustion → BggApiError with a readable message and the body only in bodyPreview', async () => {
            const fetch = sequence(response({ status: 502, body: '<html>Bad Gateway</html>' }));
            const p = rejectionOf<BggClientError>(
                build({ fetch, retry: { serverError: { maxAttempts: 1, baseDelayMs: 10, maxDelayMs: 10 } } }).hot.query(hot),
            );
            await flush();
            jest.advanceTimersByTime(50);
            const err = await p;

            expect(err.kind).toBe('server');
            const cause = err.cause as BggApiError;
            expect(cause.message).toBe('HTTP 502 from BGG');
            expect(cause.bodyPreview).toBe('<html>Bad Gateway</html>');
            expect(fetch).toHaveBeenCalledTimes(2);
        });

        it('bodyPreview never carries an echoed token or cookie', async () => {
            const echoed = [
                'GET /xmlapi2/hot',
                'Authorization: Bearer SECRET123',
                'Cookie: bggusername=alice; SessionID=COOKIEVAL42',
            ].join('\n');
            const fetch = sequence(response({ status: 400, body: echoed }));
            const err = await rejectionOf<BggClientError>(
                build({ apiKey: 'SECRET123', cookie: 'bggusername=alice; SessionID=COOKIEVAL42', fetch }).hot.query(hot),
            );

            const cause = err.cause as BggApiError;
            expect(cause.bodyPreview).toContain('GET /xmlapi2/hot');
            expect(cause.bodyPreview).not.toContain('SECRET123');
            expect(cause.bodyPreview).not.toContain('COOKIEVAL42');
            expect(cause.message).not.toContain('SECRET123');
        });
    });

    describe('abort and Retry-After', () => {
        it('abort during backoff', async () => {
            const controller = new AbortController();
            const fetch = sequence(response({ status: 503 }), response());
            const p = rejectionOf<BggClientError>(build({ fetch }).hot.query(hot, { signal: controller.signal }));
            await flush();
            expect(fetch).toHaveBeenCalledTimes(1);

            controller.abort();
            expect(await settledWithoutTimers(p)).toBe(true);
            const err = await p;

            expect(err.kind).toBe('aborted');
            expect(err.endpoint).toBe('hot');
            expect(fetch).toHaveBeenCalledTimes(1);
        });

        it('client signal aborted during backoff → kind aborted, no further attempt', async () => {
            const controller = new AbortController();
            const fetch = sequence(response({ status: 502 }), response());
            const p = rejectionOf<BggClientError>(build({ fetch, signal: controller.signal }).hot.query(hot));
            await flush();

            controller.abort();
            expect(await settledWithoutTimers(p)).toBe(true);
            const err = await p;

            expect(err.kind).toBe('aborted');
            expect(fetch).toHaveBeenCalledTimes(1);
        });

        it('an abort reason thrown by the inner fetcher is never retried', async () => {
            const controller = new AbortController();
            const reason = new Error('stop');
            const inner = new StubFetcher([
                () => {
                    controller.abort(reason);
                    return Promise.reject(reason);
                },
                () => Promise.resolve('<x/>'),
            ]);
            const r = new RetryingFetcher(inner, resolveRetryOptions(undefined));

            await expect(r.doFetch(URL_, { signal: controller.signal })).rejects.toBe(reason);
            expect(inner.calls).toBe(1);
        });

        it('delay(ms, signal) rejects with the abort reason when aborted', async () => {
            const r = new RetryingFetcher(new StubFetcher([]), resolveRetryOptions(undefined));
            const controller = new AbortController();
            const reason = new Error('cancelled');
            const p = r.delay(60_000, controller.signal);
            controller.abort(reason);

            await expect(p).rejects.toBe(reason);
        });

        it('Retry-After: 120 → an immediate BggRateLimitError', async () => {
            const fetch = sequence(response({ status: 429, headers: { 'Retry-After': '120' } }), response());
            const p = rejectionOf<BggClientError>(build({ fetch }).hot.query(hot));

            expect(await settledWithoutTimers(p)).toBe(true);
            const err = await p;
            expect(err.kind).toBe('rate-limited');
            expect(err.cause).toBeInstanceOf(BggRateLimitError);
            expect((err.cause as BggRateLimitError).retryAfterMs).toBe(120000);
            expect(fetch).toHaveBeenCalledTimes(1);
        });

        it.each([['a string', '60000'], ['a negative number', -1], ['NaN', NaN]])(
            'retry.maxRetryAfterMs as %s throws BggValidationError at construction',
            (_label, value) => {
                expect(() => build({ fetch: mockFetch(), retry: { maxRetryAfterMs: value as number } })).toThrow(
                    BggValidationError,
                );
            },
        );

        it('retry: { maxRetryAfterMs: 200_000 } → it waits instead', async () => {
            const fetch = sequence(
                response({ status: 429, headers: { 'Retry-After': '120' } }),
                response({ body: EMPTY_HOT_XML }),
            );
            const p = build({ fetch, retry: { maxRetryAfterMs: 200_000 } }).hot.query(hot);

            expect(await settledWithoutTimers(p)).toBe(false);
            jest.advanceTimersByTime(119_000);
            await flush();
            expect(fetch).toHaveBeenCalledTimes(1);

            jest.advanceTimersByTime(2_000);
            await expect(p).resolves.toEqual([]);
            expect(fetch).toHaveBeenCalledTimes(2);
        });
    });

    describe('retry buckets', () => {
        it('an inner TypeError that is not a BggNetworkError is not retried (kind unknown)', async () => {
            const error = new TypeError('Cannot read properties of undefined');
            const inner = new StubFetcher([() => Promise.reject(error), () => Promise.resolve('<x/>')]);
            const r = new RetryingFetcher(inner, resolveRetryOptions(undefined));

            const thrown = await rejectionOf<Error>(r.doFetch(URL_, {}));

            expect(thrown).toBe(error);
            expect(inner.calls).toBe(1);
            expect(new BggClientError('hot', thrown).kind).toBe('unknown');
        });

        it.each([
            ['BggNetworkError', () => new BggNetworkError(URL_, new TypeError('fetch failed'))],
            ['BggRequestTimeoutError', () => new BggRequestTimeoutError(URL_, 1000)],
        ])('a %s is retried under networkError', async (_name, make) => {
            const inner = new StubFetcher([
                () => Promise.reject(make()),
                () => Promise.reject(make()),
                () => Promise.resolve('<x/>'),
            ]);
            const r = new RetryingFetcher(
                inner,
                resolveRetryOptions({ networkError: { maxAttempts: 2, baseDelayMs: 10, maxDelayMs: 10 } }),
            );
            const p = r.doFetch(URL_, {});
            for (let i = 0; i < 5; i++) {
                await flush();
                jest.advanceTimersByTime(50);
            }

            await expect(p).resolves.toBe('<x/>');
            expect(inner.calls).toBe(3);
        });
    });
});
