import { TextFetcher } from '../../../src/fetcher/concrete/TextFetcher';
import { RawHttpError } from '../../../src/fetcher/concrete/RawHttpError';
import { BggAuthError, BggNetworkError, BggRequestTimeoutError } from '../../../src/errors';
import { BGG_API_BASE_URL } from '../../../src/constants';
import type { FetchResponseLike } from '../../../src/fetcher';
import { VERSION } from '../../../src/version';
import {
    hangingFetch,
    mockFetch,
    rejectionOf,
    response,
    sentHeaderNames,
    sentHeaders,
} from '../utils/fetchMock';

const URL_ = 'https://example.com/q';

describe('TextFetcher (no retry)', () => {
    it('returns text on 200 with a GET', async () => {
        const fetch = mockFetch(() => Promise.resolve(response({ body: '<items/>' })));
        const fetcher = new TextFetcher({ apiKey: 'TEST_KEY', fetch, timeoutMs: 0 });

        await expect(fetcher.doFetch(URL_, {})).resolves.toBe('<items/>');
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][0]).toBe(URL_);
        expect(fetch.mock.calls[0][1].method).toBe('GET');
    });

    it('throws RawHttpError on 404 (no retry)', async () => {
        const fetch = mockFetch(() => Promise.resolve(response({ status: 404, body: 'Not Found' })));
        const fetcher = new TextFetcher({ apiKey: 'K', fetch });

        const err = await rejectionOf<RawHttpError>(fetcher.doFetch(URL_, {}));

        expect(err).toBeInstanceOf(RawHttpError);
        expect(err.status).toBe(404);
        expect(err.bodyPreview).toBe('Not Found');
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('treats 202 as non-success and throws RawHttpError(202)', async () => {
        const fetch = mockFetch(() => Promise.resolve(response({ status: 202, ok: true })));
        const fetcher = new TextFetcher({ apiKey: 'K', fetch });

        const err = await rejectionOf<RawHttpError>(fetcher.doFetch(URL_, {}));

        expect(err).toBeInstanceOf(RawHttpError);
        expect(err.status).toBe(202);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('parses Retry-After in seconds into ms', async () => {
        const fetch = mockFetch(() => Promise.resolve(response({ status: 429, headers: { 'Retry-After': '3' } })));
        const err = await rejectionOf<RawHttpError>(new TextFetcher({ apiKey: 'K', fetch }).doFetch(URL_, {}));

        expect(err.status).toBe(429);
        expect(err.retryAfterMs).toBe(3000);
    });

    it('parses Retry-After as HTTP-date into ms', async () => {
        const future = new Date(Date.now() + 5000).toUTCString();
        const fetch = mockFetch(() => Promise.resolve(response({ status: 503, headers: { 'Retry-After': future } })));
        const err = await rejectionOf<RawHttpError>(new TextFetcher({ apiKey: 'K', fetch }).doFetch(URL_, {}));

        // Allow ±1500 ms slop for clock drift in test runs.
        expect(err.retryAfterMs).toBeGreaterThanOrEqual(3500);
        expect(err.retryAfterMs).toBeLessThanOrEqual(6500);
    });

    it('returns undefined retryAfterMs when no header is present', async () => {
        const fetch = mockFetch(() => Promise.resolve(response({ status: 429 })));
        const err = await rejectionOf<RawHttpError>(new TextFetcher({ apiKey: 'K', fetch }).doFetch(URL_, {}));

        expect(err.retryAfterMs).toBeUndefined();
    });
});

describe('TextFetcher — headers', () => {
    it('sends Authorization: Bearer <apiKey> and the default User-Agent', async () => {
        const fetch = mockFetch();
        await new TextFetcher({ apiKey: 'TEST_KEY', fetch }).doFetch(URL_, {});

        expect(sentHeaders(fetch).Authorization).toBe('Bearer TEST_KEY');
        expect(sentHeaders(fetch)['User-Agent']).toBe(`bgg-ts-client/${VERSION}`);
    });

    it('does not send Cookie header when no cookie configured', async () => {
        const fetch = mockFetch();
        await new TextFetcher({ apiKey: 'K', fetch }).doFetch(URL_, {});

        expect(sentHeaderNames(fetch)).not.toContain('cookie');
    });

    it('sends Cookie header verbatim when cookie configured', async () => {
        const fetch = mockFetch();
        const cookie = 'bggusername=alice; bggpassword=hash; SessionID=abc';
        await new TextFetcher({ apiKey: 'K', cookie, fetch }).doFetch(URL_, {});

        expect(sentHeaders(fetch).Cookie).toBe(cookie);
    });

    it('per-call apiKey and cookie beat the configured ones', async () => {
        const fetch = mockFetch();
        await new TextFetcher({ apiKey: 'K', cookie: 'a=1', fetch }).doFetch(URL_, { apiKey: 'P', cookie: 'b=2' });

        expect(sentHeaders(fetch).Authorization).toBe('Bearer P');
        expect(sentHeaders(fetch).Cookie).toBe('b=2');
    });

    it('lets user headers through but not over Authorization, Cookie or User-Agent', async () => {
        const fetch = mockFetch();
        await new TextFetcher({
            apiKey: 'K',
            fetch,
            headers: { 'AUTHORIZATION': 'x', 'Cookie': 'y', 'User-Agent': 'z', 'Accept': 'application/xml' },
        }).doFetch(URL_, {});

        expect(sentHeaders(fetch)).toEqual({
            Accept: 'application/xml',
            'User-Agent': `bgg-ts-client/${VERSION}`,
            Authorization: 'Bearer K',
        });
    });
});

describe('TextFetcher — auth rule', () => {
    it('defaults to the BGG host', () => {
        expect(new TextFetcher({}).baseUrl).toBe(BGG_API_BASE_URL);
    });

    it('refuses a key-less request to a BGG host before calling fetch', async () => {
        const fetch = mockFetch();
        const err = await rejectionOf<BggAuthError>(new TextFetcher({ fetch }).doFetch(`${BGG_API_BASE_URL}/hot`, {}));

        expect(err).toBeInstanceOf(BggAuthError);
        expect(err.reason).toBe('missing-token');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('sends no Authorization header to a proxy when no key resolves', async () => {
        const fetch = mockFetch();
        await new TextFetcher({ fetch, baseUrl: 'https://proxy.example.com/bgg' })
            .doFetch('https://proxy.example.com/bgg/hot', { apiKey: ' ' });

        expect(sentHeaderNames(fetch)).not.toContain('authorization');
    });
});

describe('TextFetcher — failures, timeout and abort', () => {
    it('wraps a rejected fetch in BggNetworkError', async () => {
        const boom = new TypeError('fetch failed');
        const fetch = mockFetch(() => Promise.reject(boom));

        const err = await rejectionOf<BggNetworkError>(new TextFetcher({ apiKey: 'K', fetch }).doFetch(URL_, {}));

        expect(err).toBeInstanceOf(BggNetworkError);
        expect(err.url).toBe(URL_);
        expect(err.cause).toBe(boom);
    });

    it('wraps a failed body read in BggNetworkError', async () => {
        const boom = new TypeError('terminated');
        const fetch = mockFetch(() => Promise.resolve({ ...response(), text: () => Promise.reject(boom) }));

        const err = await rejectionOf<BggNetworkError>(new TextFetcher({ apiKey: 'K', fetch }).doFetch(URL_, {}));

        expect(err).toBeInstanceOf(BggNetworkError);
        expect(err.cause).toBe(boom);
    });

    it('throws BggRequestTimeoutError when an attempt exceeds timeoutMs', async () => {
        const fetch = hangingFetch();
        const err = await rejectionOf<BggRequestTimeoutError>(
            new TextFetcher({ apiKey: 'K', fetch, timeoutMs: 10 }).doFetch(URL_, {})
        );

        expect(err).toBeInstanceOf(BggRequestTimeoutError);
        expect(err.timeoutMs).toBe(10);
        expect(err.url).toBe(URL_);
    });

    it('per-call timeoutMs beats the configured one; 0 disables it', async () => {
        const fetch = mockFetch(() => new Promise((resolve) => setTimeout(() => resolve(response({ body: 'late' })), 30)));
        const fetcher = new TextFetcher({ apiKey: 'K', fetch, timeoutMs: 5 });

        await expect(fetcher.doFetch(URL_, { timeoutMs: 0 })).resolves.toBe('late');
    });

    it('passes no signal when there is neither a timeout nor a signal', async () => {
        const fetch = mockFetch();
        await new TextFetcher({ apiKey: 'K', fetch, timeoutMs: 0 }).doFetch(URL_, {});

        expect(fetch.mock.calls[0][1].signal).toBeUndefined();
    });

    it('rethrows the per-call signal reason when it aborts mid-flight', async () => {
        const fetch = hangingFetch();
        const controller = new AbortController();
        const reason = new Error('stop');

        const pending = new TextFetcher({ apiKey: 'K', fetch, timeoutMs: 0 }).doFetch(URL_, { signal: controller.signal });
        controller.abort(reason);

        await expect(pending).rejects.toBe(reason);
        expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
    });

    it('rethrows the client signal reason when it aborts mid-flight', async () => {
        const fetch = hangingFetch();
        const controller = new AbortController();
        const reason = new Error('shutdown');

        const pending = new TextFetcher({ apiKey: 'K', fetch, timeoutMs: 1000, signal: controller.signal }).doFetch(URL_, {});
        controller.abort(reason);

        await expect(pending).rejects.toBe(reason);
    });

    it('does not call fetch when a signal is already aborted', async () => {
        const fetch = mockFetch();
        const controller = new AbortController();
        const reason = new Error('already');
        controller.abort(reason);

        await expect(
            new TextFetcher({ apiKey: 'K', fetch }).doFetch(URL_, { signal: controller.signal })
        ).rejects.toBe(reason);
        expect(fetch).not.toHaveBeenCalled();
    });
});

describe('TextFetcher — credentials never reach a network error', () => {
    /** Every string an error exposes, down its cause chain. */
    const exposedText = (err: unknown): string => {
        const parts: string[] = [];
        let current: unknown = err;
        for (let depth = 0; current !== undefined && current !== null && depth < 6; depth++) {
            parts.push(String(current));
            if (current instanceof Error) parts.push(current.message, current.stack ?? '');
            current = (current as { cause?: unknown }).cause;
        }
        return parts.join('\n');
    };

    it('redacts a key quoted verbatim by fetch (as Node native fetch does)', async () => {
        // The transport alone does not validate: this is the defence-in-depth path.
        const apiKey = 'RAWSECRET\nx';
        const fetch = mockFetch(() => Promise.reject(new TypeError(`Headers.append: "Bearer ${apiKey}" is an invalid header value.`)));

        const err = await rejectionOf<BggNetworkError>(new TextFetcher({ apiKey, fetch, timeoutMs: 0 }).doFetch(URL_, {}));

        expect(err).toBeInstanceOf(BggNetworkError);
        expect(err.message).toMatch(/invalid header value/);
        expect((err.cause as Error).name).toBe('TypeError');
        expect(exposedText(err)).not.toContain('RAWSECRET');
    });

    it('redacts an escaped rendering and a nested cause, and keeps the error code', async () => {
        const cookie = 'sid=ESCAPEDSECRET\r\nx=1';
        const inner = Object.assign(new Error(`bad value ${JSON.stringify(cookie)}`), { code: 'ERR_INVALID_CHAR' });
        const outer = Object.assign(new TypeError('fetch failed'), { cause: inner });
        const fetch = mockFetch(() => Promise.reject(outer));

        const err = await rejectionOf<BggNetworkError>(
            new TextFetcher({ apiKey: 'k', cookie, fetch, timeoutMs: 0 }).doFetch(URL_, {})
        );

        expect(exposedText(err)).not.toContain('ESCAPEDSECRET');
        const nested = (err.cause as { cause?: { code?: string } }).cause;
        expect(nested?.code).toBe('ERR_INVALID_CHAR');
    });

    it('keeps an error that holds no secret as-is', async () => {
        const boom = new TypeError('fetch failed');
        const fetch = mockFetch(() => Promise.reject(boom));

        const err = await rejectionOf<BggNetworkError>(new TextFetcher({ apiKey: 'K', fetch, timeoutMs: 0 }).doFetch(URL_, {}));

        expect(err.cause).toBe(boom);
    });
});

describe('TextFetcher — fetch receiver', () => {
    it('calls the injected fetch unbound', async () => {
        const receivers: unknown[] = [];
        const fetch = function (this: unknown): Promise<FetchResponseLike> {
            'use strict';
            receivers.push(this);
            return Promise.resolve(response());
        };

        await new TextFetcher({ apiKey: 'K', fetch, timeoutMs: 0 }).doFetch(URL_, {});

        expect(receivers).toEqual([undefined]);
    });
});
