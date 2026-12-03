import { BggClient } from '../../../src/master';
import { BggClientError, BggNetworkError, BggValidationError } from '../../../src/errors';
import type { BggClientOptions } from '../../../src/client/dto/BggClientOptions';
import type { FetchLike, FetchResponseLike } from '../../../src/fetcher';
import { mockFetch, rejectionOf, response } from '../utils/fetchMock';

/**
 * Native fetch rejects an invalid header value with a message that quotes the
 * value verbatim (Node 22: `Headers.append: "Bearer TOKEN\nx" is an invalid
 * header value.`). No token or cookie may reach an error message that way.
 */

/** Builds a client with no timeout and no network retries (Create is still a singleton: use CreateNew). */
const build = (options: BggClientOptions) =>
    BggClient.CreateNew({ timeoutMs: 0, retry: { networkError: { maxAttempts: 0 } }, ...options });

const hot = { type: 'boardgame' as const };

/** Every string an error exposes: its message, String(), and the same for each cause down the chain. */
function exposedText(err: unknown): string {
    const parts: string[] = [];
    let current: unknown = err;
    for (let depth = 0; current !== undefined && current !== null && depth < 6; depth++) {
        parts.push(String(current));
        if (current instanceof Error) {
            parts.push(current.message, current.stack ?? '');
        }
        current = (current as { cause?: unknown }).cause;
    }
    return parts.join('\n');
}

function constructionError(options: BggClientOptions): unknown {
    try {
        BggClient.CreateNew({ fetch: mockFetch(), ...options });
    } catch (e) {
        return e;
    }
    throw new Error('expected construction to throw');
}

describe('header-unsafe credentials are rejected without echoing them', () => {
    it.each([
        ['a line feed', 'SECRETTOKEN\nx'],
        ['a carriage return', 'SECRETTOKEN\rx'],
        ['a NUL', 'SECRETTOKEN\0x'],
        ['a non-Latin-1 character', 'SECRETTOKEN€'],
    ])('apiKey containing %s throws BggValidationError at construction', (_label, apiKey) => {
        const err = constructionError({ apiKey });

        expect(err).toBeInstanceOf(BggValidationError);
        expect((err as BggValidationError).endpoint).toBe('client');
        expect((err as Error).message).toMatch(/apiKey/);
        expect(exposedText(err)).not.toContain('SECRETTOKEN');
    });

    it('a cookie with a line break throws BggValidationError at construction', () => {
        const err = constructionError({ apiKey: 'k', cookie: 'session=SECRETCOOKIE\r\nx=1' });

        expect(err).toBeInstanceOf(BggValidationError);
        expect((err as Error).message).toMatch(/cookie/);
        expect(exposedText(err)).not.toContain('SECRETCOOKIE');
    });

    it('a header value with a line break throws BggValidationError at construction', () => {
        const err = constructionError({ apiKey: 'k', headers: { 'X-Proxy-Token': 'SECRETHEADER\nx' } });

        expect(err).toBeInstanceOf(BggValidationError);
        expect((err as Error).message).toMatch(/X-Proxy-Token/);
        expect(exposedText(err)).not.toContain('SECRETHEADER');
    });

    it('a per-call apiKey with a line break rejects with kind validation and never calls fetch', async () => {
        const fetch = mockFetch();
        const err = await rejectionOf<BggClientError>(build({ fetch, apiKey: 'k' }).hot.query(hot, { apiKey: 'PERCALLSECRET\nx' }));

        expect(err).toBeInstanceOf(BggValidationError);
        expect(err.kind).toBe('validation');
        expect(err.endpoint).toBe('hot');
        expect(exposedText(err)).not.toContain('PERCALLSECRET');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('a per-call cookie with a line break rejects with kind validation and never calls fetch', async () => {
        const fetch = mockFetch();
        const err = await rejectionOf<BggClientError>(
            build({ fetch, apiKey: 'k' }).thing.query({ id: 1 }, { cookie: 'session=PERCALLCOOKIE\nx' })
        );

        expect(err.kind).toBe('validation');
        expect(err.endpoint).toBe('thing');
        expect(exposedText(err)).not.toContain('PERCALLCOOKIE');
        expect(fetch).not.toHaveBeenCalled();
    });
});

describe('transport errors never carry credentials', () => {
    /** A fetch that rejects the way native fetch does, quoting the offending header value. */
    const quotingFetch = () =>
        mockFetch().mockImplementation((_url, init) =>
            Promise.reject(new TypeError(`Headers.append: "${init.headers.Authorization}" is an invalid header value.`))
        );

    it('redacts the client key and Bearer value from a wrapped network error', async () => {
        const fetch = quotingFetch();
        const err = await rejectionOf<BggClientError>(build({ fetch, apiKey: 'CLIENTSECRETKEY' }).hot.query(hot));

        expect(err.kind).toBe('network');
        expect(err.cause).toBeInstanceOf(BggNetworkError);
        expect(err.message).toMatch(/invalid header value/);
        expect(exposedText(err)).not.toContain('CLIENTSECRETKEY');
    });

    it('redacts a per-call key from a wrapped network error', async () => {
        const fetch = quotingFetch();
        const err = await rejectionOf<BggClientError>(build({ fetch, apiKey: 'k' }).hot.query(hot, { apiKey: 'CALLSECRETKEY' }));

        expect(exposedText(err)).not.toContain('CALLSECRETKEY');
    });

    it('redacts the cookie from a wrapped network error', async () => {
        const fetch = mockFetch().mockImplementation((_url, init) =>
            Promise.reject(new TypeError(`Headers.append: "${init.headers.Cookie}" is an invalid header value.`))
        );
        const err = await rejectionOf<BggClientError>(
            build({ fetch, baseUrl: 'https://proxy.example.com/bgg', cookie: 'session=SECRETCOOKIEVALUE' }).hot.query(hot)
        );

        expect(err.kind).toBe('network');
        expect(exposedText(err)).not.toContain('SECRETCOOKIEVALUE');
    });
});

describe('fetch is called unbound', () => {
    it('invokes a user-supplied fetch without the client as its receiver (browsers throw Illegal invocation)', async () => {
        const receivers: unknown[] = [];
        const strictFetch: FetchLike = function (this: unknown): Promise<FetchResponseLike> {
            'use strict';
            receivers.push(this);
            return Promise.resolve(response());
        };

        await build({ fetch: strictFetch, apiKey: 'k' }).hot.query(hot);

        expect(receivers).toEqual([undefined]);
    });
});
