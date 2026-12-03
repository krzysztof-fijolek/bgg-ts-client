import { BggClient } from '../../../src/master';
import { BggClientError, BggValidationError } from '../../../src/errors';
import { resolveRetryOptions } from '../../../src/fetcher/concrete/RetryOptions';
import type { BggClientOptions } from '../../../src/client/dto/BggClientOptions';
import type { RequestOptions } from '../../../src/client/dto/RequestOptions';
import { mockFetch, rejectionOf, response } from '../utils/fetchMock';

const create = (options: Record<string, unknown>) =>
    BggClient.Create({ apiKey: 'k', fetch: mockFetch(), timeoutMs: 0, throttle: false, ...(options as BggClientOptions) });

function constructionError(options: Record<string, unknown>): BggValidationError {
    try {
        create(options);
    } catch (e) {
        return e as BggValidationError;
    }
    throw new Error('expected construction to throw');
}

describe('retry buckets are validated at construction', () => {
    it.each([
        ['maxAttempts NaN', { queued: { maxAttempts: NaN } }, /retry\.queued\.maxAttempts/],
        ['maxAttempts negative', { rateLimited: { maxAttempts: -1 } }, /retry\.rateLimited\.maxAttempts/],
        ['maxAttempts fractional', { serverError: { maxAttempts: 1.5 } }, /retry\.serverError\.maxAttempts/],
        ['maxAttempts Infinity', { networkError: { maxAttempts: Infinity } }, /retry\.networkError\.maxAttempts/],
        ['maxAttempts a string', { queued: { maxAttempts: 'many' } }, /retry\.queued\.maxAttempts/],
        ['baseDelayMs negative', { queued: { baseDelayMs: -1 } }, /retry\.queued\.baseDelayMs/],
        ['baseDelayMs NaN', { rateLimited: { baseDelayMs: NaN } }, /retry\.rateLimited\.baseDelayMs/],
        ['maxDelayMs a string', { serverError: { maxDelayMs: '10' } }, /retry\.serverError\.maxDelayMs/],
        ['maxDelayMs above the timer limit', { serverError: { maxDelayMs: 3_000_000_000 } }, /retry\.serverError\.maxDelayMs/],
        ['a bucket that is not an object', { queued: 5 }, /retry\.queued/],
        ['a null bucket', { queued: null }, /retry\.queued/],
    ])('%s throws BggValidationError', (_label, retry, message) => {
        const err = constructionError({ retry });
        expect(err).toBeInstanceOf(BggValidationError);
        expect(err.endpoint).toBe('client');
        expect(err.message).toMatch(message);
    });

    it('an explicit undefined field keeps the default (no unbounded retries)', () => {
        const resolved = resolveRetryOptions({
            queued: { maxAttempts: undefined, baseDelayMs: undefined, maxDelayMs: undefined },
            rateLimited: { maxAttempts: undefined },
        });
        expect(resolved.queued).toEqual({ baseDelayMs: 2000, maxDelayMs: 30000, maxAttempts: 8 });
        expect(resolved.rateLimited.maxAttempts).toBe(5);
    });

    it('a client with maxAttempts: undefined gives up after the default budget', async () => {
        const fetch = mockFetch(() => Promise.resolve(response({ status: 503, body: '' })));
        const client = create({
            fetch,
            retry: { rateLimited: { maxAttempts: undefined, baseDelayMs: 0, maxDelayMs: 0 } },
        });
        const err = await rejectionOf<BggClientError>(client.hot.query({ type: 'boardgame' }));
        expect(err.kind).toBe('rate-limited');
        expect(fetch).toHaveBeenCalledTimes(6);
    });

    it('valid buckets and undefined fields are accepted', () => {
        expect(() => create({
            retry: {
                queued: { maxAttempts: 0 },
                rateLimited: { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 100 },
                serverError: { maxAttempts: undefined },
                networkError: {},
            },
        })).not.toThrow();
    });
});

describe('timeoutMs above the timer limit', () => {
    it('throws at construction', () => {
        const err = constructionError({ timeoutMs: 3_000_000_000 });
        expect(err).toBeInstanceOf(BggValidationError);
        expect(err.message).toMatch(/timeoutMs/);
    });

    it('2147483647 is accepted', () => {
        expect(() => create({ timeoutMs: 2_147_483_647 })).not.toThrow();
    });
});

describe('header names and userAgent are validated at construction', () => {
    it.each([['X Bad Name'], ['Bad:Header'], [''], ['Ünicode']])('header name %j throws', (name) => {
        const err = constructionError({ headers: { [name]: 'v' } });
        expect(err).toBeInstanceOf(BggValidationError);
        expect(err.message).toMatch(/header name/);
    });

    it('a valid header name is accepted', () => {
        expect(() => create({ headers: { 'X-Custom_Header.1': 'v' } })).not.toThrow();
    });

    it('a userAgent with a line break throws', () => {
        const err = constructionError({ userAgent: 'my-app\r\nX-Evil: 1' });
        expect(err).toBeInstanceOf(BggValidationError);
        expect(err.message).toMatch(/userAgent/);
    });
});

describe('per-call options are validated before any request', () => {
    const cases: Array<[string, unknown]> = [
        ['timeoutMs -1', { timeoutMs: -1 }],
        ['timeoutMs NaN', { timeoutMs: NaN }],
        ['timeoutMs Infinity', { timeoutMs: Infinity }],
        ['timeoutMs above the timer limit', { timeoutMs: 2_147_483_648 }],
        ['timeoutMs a string', { timeoutMs: '100' }],
        ['signal that is not an AbortSignal', { signal: {} }],
        ['cache that is not a boolean', { cache: 'no' }],
        ['apiKey that is not a string', { apiKey: 42 }],
        ['cookie that is not a string', { cookie: {} }],
        ['options that are not an object', 'fast'],
    ];

    it.each(cases)('%s rejects with kind validation and no fetch', async (_label, options) => {
        const fetch = mockFetch();
        const client = create({ fetch });
        const err = await rejectionOf<BggClientError>(client.hot.query({ type: 'boardgame' }, options as RequestOptions));

        expect(err).toBeInstanceOf(BggValidationError);
        expect(err.kind).toBe('validation');
        expect(err.endpoint).toBe('hot');
        expect(fetch).not.toHaveBeenCalled();
    });

    it.each(cases)('%s rejects through queryAll and queryWithProgress too', async (_label, options) => {
        const fetch = mockFetch();
        const client = create({ fetch });
        const a = await rejectionOf<BggClientError>(client.plays.queryAll({ username: 'u' }, options as RequestOptions));
        const b = await rejectionOf<BggClientError>(client.thing.queryWithProgress({ id: [1, 2] }, options as RequestOptions));
        expect(a.kind).toBe('validation');
        expect(b.kind).toBe('validation');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('valid per-call options are accepted', async () => {
        const client = create({});
        await expect(client.hot.query({ type: 'boardgame' }, {
            timeoutMs: 0, cache: true, signal: new AbortController().signal, apiKey: 'x', cookie: 'a=b',
        })).resolves.toEqual([]);
        await expect(client.hot.query({ type: 'boardgame' }, null as unknown as RequestOptions)).resolves.toEqual([]);
    });
});
