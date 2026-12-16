import { BggClient } from '../../../src/master';
import {
    BggAbortError,
    BggClientError,
    BggNetworkError,
    BggRequestTimeoutError,
    BggValidationError,
} from '../../../src/errors';
import { VERSION } from '../../../src/version';
import type { BggClientOptions } from '../../../src/client/dto/BggClientOptions';
import {
    hangingFetch,
    mockFetch,
    rejectionOf,
    sentHeaderNames,
    sentHeaders,
} from '../utils/fetchMock';

/** Builds a client with no timeout and no network retries. */
const build = (options: BggClientOptions) =>
    BggClient.Create({ timeoutMs: 0, throttle: false, retry: { networkError: { maxAttempts: 0 } }, ...options });

const hot = { type: 'boardgame' as const };

/** Defines a global for the duration of `run`, then restores the previous state. */
async function withGlobal(name: string, value: unknown, run: () => Promise<void>): Promise<void> {
    const g = globalThis as Record<string, unknown>;
    const had = Object.prototype.hasOwnProperty.call(g, name);
    const previous = Object.getOwnPropertyDescriptor(g, name);
    Object.defineProperty(g, name, { value, configurable: true, writable: true });
    try {
        await run();
    } finally {
        if (had && previous) Object.defineProperty(g, name, previous);
        else delete g[name];
    }
}

describe('request headers', () => {
    it('sends Authorization: Bearer <key> and the default User-Agent', async () => {
        const fetch = mockFetch();
        await build({ fetch, apiKey: 'k' }).hot.query(hot);

        expect(fetch.mock.calls[0][1].method).toBe('GET');
        expect(sentHeaders(fetch).Authorization).toBe('Bearer k');
        expect(sentHeaders(fetch)['User-Agent']).toBe(`bgg-ts-client/${VERSION}`);
    });

    it('sends no User-Agent with userAgent: false', async () => {
        const fetch = mockFetch();
        await build({ fetch, apiKey: 'k', userAgent: false }).hot.query(hot);

        expect(sentHeaderNames(fetch)).not.toContain('user-agent');
    });

    it('sends a custom userAgent string', async () => {
        const fetch = mockFetch();
        await build({ fetch, apiKey: 'k', userAgent: 'my-app/2.0' }).hot.query(hot);

        expect(sentHeaders(fetch)['User-Agent']).toBe('my-app/2.0');
    });

    it('sends no User-Agent when globalThis.document exists (browser)', async () => {
        await withGlobal('document', {}, async () => {
            const fetch = mockFetch();
            await build({ fetch, apiKey: 'k' }).hot.query(hot);

            expect(sentHeaderNames(fetch)).not.toContain('user-agent');
        });
    });

    it('sends no User-Agent when WorkerGlobalScope is defined (web worker)', async () => {
        await withGlobal('WorkerGlobalScope', function WorkerGlobalScope() { /* marker */ }, async () => {
            const fetch = mockFetch();
            await build({ fetch, apiKey: 'k' }).hot.query(hot);

            expect(sentHeaderNames(fetch)).not.toContain('user-agent');
        });
    });

    it('still sends User-Agent on Cloudflare Workers, which define WorkerGlobalScope but are a server runtime', async () => {
        await withGlobal('WorkerGlobalScope', function WorkerGlobalScope() { /* marker */ }, async () => {
            await withGlobal('navigator', { userAgent: 'Cloudflare-Workers' }, async () => {
                const fetch = mockFetch();
                await build({ fetch, apiKey: 'k' }).hot.query(hot);

                expect(sentHeaders(fetch)['User-Agent']).toBe(`bgg-ts-client/${VERSION}`);
            });
        });
    });

    it('a browser web worker (WorkerGlobalScope and a browser navigator) sends none', async () => {
        await withGlobal('WorkerGlobalScope', function WorkerGlobalScope() { /* marker */ }, async () => {
            await withGlobal('navigator', { userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0' }, async () => {
                const fetch = mockFetch();
                await build({ fetch, apiKey: 'k' }).hot.query(hot);

                expect(sentHeaderNames(fetch)).not.toContain('user-agent');
            });
        });
    });

    it('still sends User-Agent when navigator exists but document does not (Node 21+, Deno, Bun)', async () => {
        await withGlobal('navigator', { userAgent: 'Node.js/22' }, async () => {
            const fetch = mockFetch();
            await build({ fetch, apiKey: 'k' }).hot.query(hot);

            expect(sentHeaders(fetch)['User-Agent']).toBe(`bgg-ts-client/${VERSION}`);
        });
    });

    it('sends extra headers but never lets them override Authorization', async () => {
        const fetch = mockFetch();
        await build({ fetch, apiKey: 'k', headers: { Authorization: 'x', 'X-A': '1' } }).hot.query(hot);

        expect(sentHeaders(fetch).Authorization).toBe('Bearer k');
        expect(sentHeaders(fetch)['X-A']).toBe('1');
    });

    it('drops protected header names in any letter case', async () => {
        const fetch = mockFetch();
        await build({
            fetch,
            apiKey: 'k',
            cookie: 'c=1',
            headers: { authorization: 'x', COOKIE: 'evil=1', 'user-agent': 'spoof', 'x-b': '2' },
        }).hot.query(hot);

        const headers = sentHeaders(fetch);
        const names = sentHeaderNames(fetch);
        expect(names.filter((n) => n === 'authorization')).toHaveLength(1);
        expect(names.filter((n) => n === 'cookie')).toHaveLength(1);
        expect(names.filter((n) => n === 'user-agent')).toHaveLength(1);
        expect(headers.Authorization).toBe('Bearer k');
        expect(headers.Cookie).toBe('c=1');
        expect(headers['User-Agent']).toBe(`bgg-ts-client/${VERSION}`);
        expect(headers['x-b']).toBe('2');
    });

    it('does not send a user-supplied Authorization header on a proxy without a key', async () => {
        const fetch = mockFetch();
        await build({ fetch, baseUrl: 'https://proxy.example.com/bgg', headers: { Authorization: 'x' } }).hot.query(hot);

        expect(sentHeaderNames(fetch)).not.toContain('authorization');
    });
});

describe('per-call RequestOptions', () => {
    it('a per-call apiKey overrides the client key for that call only', async () => {
        const fetch = mockFetch();
        const client = build({ fetch, apiKey: 'k' });

        await client.hot.query(hot, { apiKey: 'u2' });
        await client.hot.query(hot);

        expect(sentHeaders(fetch, 0).Authorization).toBe('Bearer u2');
        expect(sentHeaders(fetch, 1).Authorization).toBe('Bearer k');
    });

    it('a blank per-call apiKey falls back to the client key', async () => {
        const fetch = mockFetch();
        await build({ fetch, apiKey: 'k' }).hot.query(hot, { apiKey: '  ' });

        expect(sentHeaders(fetch).Authorization).toBe('Bearer k');
    });

    it('a per-call cookie is sent as Cookie', async () => {
        const fetch = mockFetch();
        await build({ fetch, apiKey: 'k' }).hot.query(hot, { cookie: 'bggusername=alice' });

        expect(sentHeaders(fetch).Cookie).toBe('bggusername=alice');
    });

    it('a per-call cookie overrides the client cookie for that call only', async () => {
        const fetch = mockFetch();
        const client = build({ fetch, apiKey: 'k', cookie: 'client=1' });

        await client.hot.query(hot, { cookie: 'call=1' });
        await client.hot.query(hot);

        expect(sentHeaders(fetch, 0).Cookie).toBe('call=1');
        expect(sentHeaders(fetch, 1).Cookie).toBe('client=1');
    });

    it('a per-call timeoutMs overrides the client value', async () => {
        const fetch = hangingFetch();
        const client = build({ fetch, apiKey: 'k', timeoutMs: 0 });

        const err = await rejectionOf<BggClientError>(client.hot.query(hot, { timeoutMs: 10 }));

        expect(err.kind).toBe('timeout');
    });

    it('passes per-call options through the paginated thing client', async () => {
        const fetch = mockFetch();
        await build({ fetch }).thing.query({ id: 1 }, { apiKey: 'u3' });

        expect(sentHeaders(fetch).Authorization).toBe('Bearer u3');
    });
});

describe('transport errors', () => {
    it('wraps a rejected fetch as kind network with a BggNetworkError cause', async () => {
        const boom = new TypeError('fetch failed');
        const fetch = mockFetch(() => Promise.reject(boom));

        const err = await rejectionOf<BggClientError>(build({ fetch, apiKey: 'k' }).hot.query(hot));

        expect(err).toBeInstanceOf(BggClientError);
        expect(err.kind).toBe('network');
        expect(err.cause).toBeInstanceOf(BggNetworkError);
        expect((err.cause as BggNetworkError).cause).toBe(boom);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('times out a never-resolving fetch as kind timeout', async () => {
        const fetch = hangingFetch();

        const err = await rejectionOf<BggClientError>(build({ fetch, apiKey: 'k', timeoutMs: 10 }).hot.query(hot));

        expect(err.kind).toBe('timeout');
        expect(err.cause).toBeInstanceOf(BggRequestTimeoutError);
        expect((err.cause as BggRequestTimeoutError).timeoutMs).toBe(10);
    });

    it('hands fetch an AbortSignal that fires on timeout', async () => {
        const fetch = hangingFetch();

        await rejectionOf(build({ fetch, apiKey: 'k', timeoutMs: 10 }).hot.query(hot));

        expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
    });

    it('maps a per-call abort to kind aborted with the endpoint name', async () => {
        const fetch = hangingFetch();
        const controller = new AbortController();
        const reason = new Error('user navigated away');

        const pending = build({ fetch, apiKey: 'k' }).hot.query(hot, { signal: controller.signal });
        controller.abort(reason);
        const err = await rejectionOf<BggClientError>(pending);

        expect(err).toBeInstanceOf(BggAbortError);
        expect(err.kind).toBe('aborted');
        expect(err.endpoint).toBe('hot');
        expect((err as BggAbortError).reason).toBe(reason);
    });

    it('rejects every call of a client whose signal has aborted, without calling fetch', async () => {
        const fetch = mockFetch();
        const controller = new AbortController();
        const client = build({ fetch, apiKey: 'k', signal: controller.signal });
        controller.abort();

        const err = await rejectionOf<BggClientError>(client.thing.query({ id: 1 }));

        expect(err.kind).toBe('aborted');
        expect(err.endpoint).toBe('thing');
        expect(fetch).not.toHaveBeenCalled();
    });
});

describe('construction', () => {
    it('does not throw without an apiKey', () => {
        expect(() => BggClient.Create({ fetch: mockFetch() })).not.toThrow();
    });

    it.each([
        ['blank', '  '],
        ['empty', ''],
        ['not a string', 123 as unknown as string],
    ])('throws BggValidationError for an apiKey that is %s', (_label, apiKey) => {
        let err: unknown;
        try {
            BggClient.Create({ fetch: mockFetch(), apiKey });
        } catch (e) {
            err = e;
        }
        expect(err).toBeInstanceOf(BggValidationError);
        expect((err as BggValidationError).endpoint).toBe('client');
        expect((err as BggValidationError).kind).toBe('validation');
    });

    it('throws BggValidationError for an invalid baseUrl', () => {
        let err: unknown;
        try {
            BggClient.Create({ fetch: mockFetch(), apiKey: 'k', baseUrl: 'localhost:3000/bgg' });
        } catch (e) {
            err = e;
        }
        expect(err).toBeInstanceOf(BggValidationError);
        expect((err as Error).message).toMatch(/baseUrl must be an absolute http\(s\) URL/);
    });

    it('throws BggValidationError when there is no global fetch and none is passed', () => {
        expect(typeof (globalThis as { fetch?: unknown }).fetch).toBe('undefined');
        expect(() => BggClient.Create({ apiKey: 'k' })).toThrow(BggValidationError);
        expect(() => BggClient.Create({ apiKey: 'k' })).toThrow(/No global fetch: pass options\.fetch/);
    });

    it('uses globalThis.fetch when no fetch option is given', async () => {
        const fetch = mockFetch();
        await withGlobal('fetch', fetch, async () => {
            await build({ apiKey: 'k' }).hot.query(hot);
        });
        expect(fetch).toHaveBeenCalledTimes(1);
    });
});
