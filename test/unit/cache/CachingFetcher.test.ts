import { BggClient } from '../../../src/master';
import { MemoryCache } from '../../../src/cache';
import type { CacheAdapter, CacheOptions } from '../../../src/cache';
import { CachingFetcher } from '../../../src/fetcher/concrete/CachingFetcher';
import type { IFetcher, Limiter } from '../../../src/fetcher';
import type { RequestOptions } from '../../../src/client/dto/RequestOptions';
import type { BggClientOptions } from '../../../src/client/dto/BggClientOptions';
import { BggClientError, BggQueuedError, BggValidationError } from '../../../src/errors';
import { EMPTY_HOT_XML, mockFetch, rejectionOf, response } from '../utils/fetchMock';

const hot = { type: 'boardgame' as const };

/** A client with no timeout, no throttle and no retries, unless the test says otherwise. */
const build = (options: BggClientOptions) =>
    BggClient.Create({
        apiKey: 'k',
        timeoutMs: 0,
        throttle: false,
        retry: { queued: { maxAttempts: 0 }, networkError: { maxAttempts: 0 }, serverError: { maxAttempts: 0 } },
        ...options,
    });

/** A MemoryCache whose methods are spies, so tests can see every read and write. */
function spyAdapter() {
    const store = new MemoryCache();
    return {
        store,
        getItem: jest.fn((key: string) => store.getItem(key)),
        setItem: jest.fn((key: string, value: unknown, opts?: { ttl?: number }) => store.setItem(key, value, opts)),
        removeItem: jest.fn((key: string) => store.removeItem(key)),
    };
}

/** An inner fetcher that answers every call with `body`. */
function innerReturning(body: string) {
    const doFetch = jest.fn((_url: string, _options: RequestOptions) => Promise.resolve(body));
    const inner: IFetcher<string, string> = { baseUrl: 'https://boardgamegeek.com/xmlapi2', doFetch };
    return { inner, doFetch };
}

const caching = (inner: IFetcher<string, string>, adapter: CacheAdapter, overrides: Partial<{ ttlMs: number; cookie: string }> = {}) =>
    new CachingFetcher(inner, {
        adapter,
        ttlMs: overrides.ttlMs ?? 60_000,
        key: (url) => 'bgg:' + url,
        cookie: overrides.cookie,
    });

afterEach(() => {
    jest.useRealTimers();
});

describe('cache hits', () => {
    it('a second identical query calls fetch once', async () => {
        const fetch = mockFetch();
        const client = build({ fetch, cache: {} });

        const first = await client.hot.query(hot);
        const second = await client.hot.query(hot);

        expect(fetch).toHaveBeenCalledTimes(1);
        expect(second).toEqual(first);
    });

    it('different URLs are cached separately', async () => {
        const fetch = mockFetch();
        const client = build({ fetch, cache: {} });

        await client.hot.query({ type: 'boardgame' });
        await client.hot.query({ type: 'rpg' });

        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('is off when the option is omitted or false', async () => {
        for (const cache of [undefined, false as const]) {
            const fetch = mockFetch();
            const client = build({ fetch, cache });
            await client.hot.query(hot);
            await client.hot.query(hot, { cache: true });
            expect(fetch).toHaveBeenCalledTimes(2);
        }
    });

    it('stores { v: 1, body, expiresAt } under bgg:<url> with ttl in seconds by default', async () => {
        jest.useFakeTimers('modern');
        const now = Date.now();
        const fetch = mockFetch();
        const adapter = spyAdapter();
        await build({ fetch, cache: { adapter } }).hot.query(hot);

        const url = fetch.mock.calls[0][0];
        expect(adapter.setItem).toHaveBeenCalledTimes(1);
        expect(adapter.setItem).toHaveBeenCalledWith(
            'bgg:' + url,
            { v: 1, body: EMPTY_HOT_XML, expiresAt: now + 3_600_000 },
            { ttl: 3600 },
        );
    });

    it('uses a custom key function and rounds ttl up to whole seconds', async () => {
        const fetch = mockFetch();
        const adapter = spyAdapter();
        await build({ fetch, cache: { adapter, ttlMs: 1500, key: (url) => 'mine:' + url } }).hot.query(hot);

        const url = fetch.mock.calls[0][0];
        expect(adapter.getItem).toHaveBeenCalledWith('mine:' + url);
        expect(adapter.setItem.mock.calls[0][0]).toBe('mine:' + url);
        expect(adapter.setItem.mock.calls[0][2]).toEqual({ ttl: 2 });
    });

    it('a hit skips the throttle', async () => {
        const fetch = mockFetch();
        const limiter: Limiter = { acquire: jest.fn(() => Promise.resolve()) };
        const client = build({ fetch, cache: {}, throttle: limiter });

        await client.hot.query(hot);
        await client.hot.query(hot);

        expect(limiter.acquire).toHaveBeenCalledTimes(1);
    });
});

describe('TTL', () => {
    it('refetches once the entry expires', async () => {
        jest.useFakeTimers('modern');
        const start = Date.now();
        const fetch = mockFetch();
        const client = build({ fetch, cache: { ttlMs: 1000 } });

        await client.hot.query(hot);
        jest.setSystemTime(start + 999);
        await client.hot.query(hot);
        expect(fetch).toHaveBeenCalledTimes(1);

        jest.setSystemTime(start + 1000);
        await client.hot.query(hot);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('enforces expiresAt even when the adapter ignores ttl', async () => {
        jest.useFakeTimers('modern');
        const start = Date.now();
        const entries = new Map<string, unknown>();
        const forgetful: CacheAdapter = {
            getItem: (key) => Promise.resolve(entries.get(key) ?? null),
            setItem: (key, value) => {
                entries.set(key, value);
                return Promise.resolve();
            },
        };
        const fetch = mockFetch();
        const client = build({ fetch, cache: { adapter: forgetful, ttlMs: 1000 } });

        await client.hot.query(hot);
        jest.setSystemTime(start + 5000);
        await client.hot.query(hot);

        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('ttlMs 0 never writes', async () => {
        const fetch = mockFetch();
        const adapter = spyAdapter();
        const client = build({ fetch, cache: { adapter, ttlMs: 0 } });

        await client.hot.query(hot);
        await client.hot.query(hot);

        expect(adapter.setItem).not.toHaveBeenCalled();
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it.each([
        ['a string', 'raw'],
        ['another version', { v: 2, body: EMPTY_HOT_XML, expiresAt: Number.MAX_SAFE_INTEGER }],
        ['a body that is not a string', { v: 1, body: 42, expiresAt: Number.MAX_SAFE_INTEGER }],
        ['no expiresAt', { v: 1, body: EMPTY_HOT_XML }],
    ])('treats %s in the adapter as a miss', async (_label, stored) => {
        const fetch = mockFetch();
        const adapter: CacheAdapter = { getItem: () => Promise.resolve(stored), setItem: () => Promise.resolve() };

        await build({ fetch, cache: { adapter } }).hot.query(hot);

        expect(fetch).toHaveBeenCalledTimes(1);
    });
});

describe('bypass', () => {
    it('skips cache when cookie present (client cookie)', async () => {
        const fetch = mockFetch();
        const adapter = spyAdapter();
        const client = build({ fetch, cookie: 'SessionID=private', cache: { adapter } });

        await client.hot.query(hot);
        await client.hot.query(hot);

        expect(fetch).toHaveBeenCalledTimes(2);
        expect(adapter.getItem).not.toHaveBeenCalled();
        expect(adapter.setItem).not.toHaveBeenCalled();
    });

    it('skips cache when cookie present (per-call cookie)', async () => {
        const fetch = mockFetch();
        const adapter = spyAdapter();
        const client = build({ fetch, cache: { adapter } });

        await client.hot.query(hot); // public: written
        adapter.getItem.mockClear();
        adapter.setItem.mockClear();

        await client.hot.query(hot, { cookie: 'SessionID=private' });
        await client.hot.query(hot, { cookie: 'SessionID=private' });

        expect(fetch).toHaveBeenCalledTimes(3);
        expect(adapter.getItem).not.toHaveBeenCalled();
        expect(adapter.setItem).not.toHaveBeenCalled();
    });

    it('per-call cache: false neither reads nor writes', async () => {
        const fetch = mockFetch();
        const adapter = spyAdapter();
        const client = build({ fetch, cache: { adapter } });

        await client.hot.query(hot, { cache: false });
        await client.hot.query(hot, { cache: false });

        expect(fetch).toHaveBeenCalledTimes(2);
        expect(adapter.getItem).not.toHaveBeenCalled();
        expect(adapter.setItem).not.toHaveBeenCalled();
    });

    it('per-call cache: false does not serve an existing entry', async () => {
        const fetch = mockFetch();
        const client = build({ fetch, cache: {} });

        await client.hot.query(hot);
        await client.hot.query(hot, { cache: false });

        expect(fetch).toHaveBeenCalledTimes(2);
    });
});

describe('does not cache non-xml or error bodies', () => {
    const bodies: Array<[string, string]> = [
        ['an HTML page', '<!DOCTYPE html><html><body>Please wait</body></html>'],
        ['plain text', 'Rate limit exceeded'],
        ['an empty body', ''],
        ['an <errors> body', '<?xml version="1.0" encoding="utf-8"?><errors><error><message>Invalid</message></error></errors>'],
        ['an <error> body', '<error message="Rate limit exceeded."/>'],
    ];

    it.each(bodies)('%s is never written (through the client)', async (_label, body) => {
        const fetch = mockFetch(() => Promise.resolve(response({ body })));
        const adapter = spyAdapter();
        const client = build({ fetch, cache: { adapter } });

        await client.hot.query(hot).catch(() => undefined);
        await client.hot.query(hot).catch(() => undefined);

        expect(adapter.setItem).not.toHaveBeenCalled();
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it.each([
        ['a BOM before <errors>', '\uFEFF<errors><error><message>x</message></error></errors>'],
        ['a BOM and declaration before <errors>', '\uFEFF<?xml version="1.0"?>\n  <errors>\n<error/></errors>'],
        ['upper-case <ERROR>', '  <ERROR>boom</ERROR>'],
        ['a BOM before HTML', '\uFEFF<html><body>x</body></html>'],
    ])('%s is never written (fetcher level)', async (_label, body) => {
        const { inner } = innerReturning(body);
        const adapter = spyAdapter();

        await expect(caching(inner, adapter).doFetch('https://boardgamegeek.com/xmlapi2/hot', {})).resolves.toBe(body);

        expect(adapter.setItem).not.toHaveBeenCalled();
    });

    it.each([
        ['an unclosed comment', '<?xml version="1.0"?><items><item id="1"/><!-- x'],
        ['an unclosed CDATA section', '<items><item id="1"><![CDATA[ x'],
    ])('%s: the response parser rejects it, so the client never writes it', async (_label, body) => {
        const fetch = mockFetch(() => Promise.resolve(response({ body })));
        const adapter = spyAdapter();
        const client = build({ fetch, cache: { adapter } });

        const err = await rejectionOf<BggClientError>(client.hot.query(hot));
        await client.hot.query(hot).catch(() => undefined);

        expect(err.kind).toBe('parse');
        expect(adapter.setItem).not.toHaveBeenCalled();
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('fetcher level: doFetchDeferred writes nothing until commit(), and once', async () => {
        const { inner } = innerReturning(EMPTY_HOT_XML);
        const adapter = spyAdapter();
        const fetcher = caching(inner, adapter);

        const fetched = await fetcher.doFetchDeferred('https://boardgamegeek.com/xmlapi2/hot', {});
        expect(fetched.body).toBe(EMPTY_HOT_XML);
        expect(adapter.setItem).not.toHaveBeenCalled();

        fetched.commit();
        fetched.commit();
        expect(adapter.setItem).toHaveBeenCalledTimes(1);
    });

    it('an element that merely starts with "error" is still cached', async () => {
        const body = '<errorlog><entry/></errorlog>';
        const { inner } = innerReturning(body);
        const adapter = spyAdapter();

        await caching(inner, adapter).doFetch('https://boardgamegeek.com/xmlapi2/hot', {});

        expect(adapter.setItem).toHaveBeenCalledTimes(1);
    });

    it('XML that only needs control characters stripped is still cached', async () => {
        const body = '<items><item id="1"><name value="a\u0001b"/></item></items>';
        const { inner } = innerReturning(body);
        const adapter = spyAdapter();

        await caching(inner, adapter).doFetch('https://boardgamegeek.com/xmlapi2/hot', {});

        expect(adapter.setItem).toHaveBeenCalledTimes(1);
    });

    it('a 202 (BggQueuedError) is never written', async () => {
        const fetch = mockFetch(() => Promise.resolve(response({ status: 202, body: '' })));
        const adapter = spyAdapter();
        const client = build({ fetch, cache: { adapter } });

        const err = await rejectionOf<BggClientError>(client.hot.query(hot));

        expect(err.cause).toBeInstanceOf(BggQueuedError);
        expect(adapter.setItem).not.toHaveBeenCalled();
    });
});

describe('cache key excludes credentials', () => {
    it('neither the client nor the per-call token reaches a key or a stored value', async () => {
        const fetch = mockFetch();
        const adapter = spyAdapter();
        const client = build({ fetch, apiKey: 'CLIENT-SECRET-TOKEN', cache: { adapter } });

        await client.hot.query(hot);
        await client.hot.query(hot, { apiKey: 'PER-CALL-SECRET-TOKEN' });

        const seen = JSON.stringify([adapter.getItem.mock.calls, adapter.setItem.mock.calls]);
        expect(seen).not.toContain('CLIENT-SECRET-TOKEN');
        expect(seen).not.toContain('PER-CALL-SECRET-TOKEN');
        // BGG data is public per URL, so a per-call key shares the entry.
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('the key is the URL alone', async () => {
        const fetch = mockFetch();
        const adapter = spyAdapter();
        await build({ fetch, apiKey: 'CLIENT-SECRET-TOKEN', cache: { adapter } }).hot.query(hot);

        const keys = adapter.getItem.mock.calls.map(([key]) => key);
        expect(keys).toEqual(['bgg:' + fetch.mock.calls[0][0]]);
    });

    it('a key-less call on a BGG host never reaches the cache', async () => {
        const fetch = mockFetch();
        const adapter = spyAdapter();
        const keyed = build({ fetch, cache: { adapter } });
        await keyed.hot.query(hot); // fills the entry
        adapter.getItem.mockClear();

        const keyless = BggClient.Create({ fetch, timeoutMs: 0, throttle: false, cache: { adapter } });
        const err = await rejectionOf<BggClientError>(keyless.hot.query(hot));

        expect(err.kind).toBe('auth');
        expect(adapter.getItem).not.toHaveBeenCalled();
    });
});

describe('adapter failures fall through', () => {
    it('a getItem that rejects falls through to the network', async () => {
        const fetch = mockFetch();
        const adapter: CacheAdapter = {
            getItem: () => Promise.reject(new Error('redis down')),
            setItem: () => Promise.resolve(),
        };

        const result = await build({ fetch, cache: { adapter } }).hot.query(hot);

        expect(result).toEqual([]);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('a getItem that throws synchronously falls through to the network', async () => {
        const fetch = mockFetch();
        const adapter: CacheAdapter = {
            getItem: () => {
                throw new Error('redis down');
            },
            setItem: () => Promise.resolve(),
        };

        await expect(build({ fetch, cache: { adapter } }).hot.query(hot)).resolves.toEqual([]);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('a setItem that rejects or throws does not fail the request', async () => {
        const fetch = mockFetch();
        const rejecting: CacheAdapter = { getItem: () => Promise.resolve(null), setItem: () => Promise.reject(new Error('full')) };
        const throwing: CacheAdapter = {
            getItem: () => Promise.resolve(null),
            setItem: () => {
                throw new Error('full');
            },
        };

        await expect(build({ fetch, cache: { adapter: rejecting } }).hot.query(hot)).resolves.toEqual([]);
        await expect(build({ fetch, cache: { adapter: throwing } }).hot.query(hot)).resolves.toEqual([]);
    });

    it('a key function that throws bypasses the cache', async () => {
        const fetch = mockFetch();
        const adapter = spyAdapter();
        const client = build({
            fetch,
            cache: {
                adapter,
                key: () => {
                    throw new Error('bad key');
                },
            },
        });

        await expect(client.hot.query(hot)).resolves.toEqual([]);
        expect(adapter.getItem).not.toHaveBeenCalled();
        expect(adapter.setItem).not.toHaveBeenCalled();
    });

    it('a network failure is not swallowed and writes nothing', async () => {
        const doFetch = jest.fn(() => Promise.reject(new Error('boom')));
        const adapter = spyAdapter();

        await expect(caching({ doFetch }, adapter).doFetch('https://boardgamegeek.com/xmlapi2/hot', {})).rejects.toThrow('boom');
        expect(adapter.setItem).not.toHaveBeenCalled();
    });
});

describe('slow or hung adapters', () => {
    /** The real setImmediate: lets every pending promise chain settle. */
    const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
    const never = () => new Promise<never>(() => undefined);
    const TIMEOUT = Symbol('timeout');
    /** Resolves to `promise`'s outcome, or TIMEOUT if it has not settled within `ms`. */
    const within = <T>(promise: Promise<T>, ms = 1000) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const timeout = new Promise<typeof TIMEOUT>((r) => { timer = setTimeout(() => r(TIMEOUT), ms); });
        return Promise.race([promise.catch((err: unknown) => err), timeout]).finally(() => clearTimeout(timer as ReturnType<typeof setTimeout>));
    };

    it('abort while getItem pending rejects promptly with kind aborted (per-call signal)', async () => {
        const fetch = mockFetch();
        const getItem = jest.fn(never);
        const client = build({ fetch, cache: { adapter: { getItem, setItem: () => Promise.resolve() } } });
        const controller = new AbortController();

        const pending = client.hot.query(hot, { signal: controller.signal });
        await flush();
        expect(getItem).toHaveBeenCalledTimes(1);
        controller.abort();
        const err = await within(pending);

        expect(err).not.toBe(TIMEOUT);
        expect((err as BggClientError).kind).toBe('aborted');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('abort while getItem pending rejects promptly with kind aborted (client signal)', async () => {
        const fetch = mockFetch();
        const getItem = jest.fn(never);
        const controller = new AbortController();
        const client = build({ fetch, signal: controller.signal, cache: { adapter: { getItem, setItem: () => Promise.resolve() } } });

        const pending = client.hot.query(hot);
        await flush();
        controller.abort();
        const err = await within(pending);

        expect(err).not.toBe(TIMEOUT);
        expect((err as BggClientError).kind).toBe('aborted');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('a pending getItem with no abort still serves the network once it settles', async () => {
        const fetch = mockFetch();
        let answer: (value: unknown) => void = () => undefined;
        const getItem = () => new Promise<unknown>((resolve) => (answer = resolve));
        const client = build({ fetch, cache: { adapter: { getItem, setItem: () => Promise.resolve() } } });
        const controller = new AbortController();

        const pending = client.hot.query(hot, { signal: controller.signal });
        await flush();
        answer(null);

        await expect(pending).resolves.toEqual([]);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('a slow setItem does not delay the response', async () => {
        const fetch = mockFetch();
        const setItem = jest.fn(never);
        const client = build({ fetch, cache: { adapter: { getItem: () => Promise.resolve(null), setItem } } });

        const result = await within(client.hot.query(hot));

        expect(result).toEqual([]);
        expect(setItem).toHaveBeenCalledTimes(1);
    });

    it('a rejecting setItem causes no unhandled rejection', async () => {
        const unhandled = jest.fn();
        process.on('unhandledRejection', unhandled);
        try {
            const fetch = mockFetch();
            const setItem = jest.fn(() => Promise.reject(new Error('full')));
            const client = build({ fetch, cache: { adapter: { getItem: () => Promise.resolve(null), setItem } } });

            await expect(client.hot.query(hot)).resolves.toEqual([]);
            await flush();
            await flush();

            expect(setItem).toHaveBeenCalledTimes(1);
            expect(unhandled).not.toHaveBeenCalled();
        } finally {
            process.off('unhandledRejection', unhandled);
        }
    });
});

describe('cache option validation', () => {
    it.each<[string, unknown]>([
        ['a string', 'yes'],
        ['true', true],
        ['null', null],
        ['an array', []],
        ['an adapter without setItem', { adapter: { getItem: () => Promise.resolve(null) } }],
        ['an adapter that is not an object', { adapter: 'redis' }],
        ['a removeItem that is not a function', { adapter: { getItem: () => null, setItem: () => undefined, removeItem: 1 } }],
        ['a negative ttlMs', { ttlMs: -1 }],
        ['an infinite ttlMs', { ttlMs: Infinity }],
        ['a string ttlMs', { ttlMs: '60' }],
        ['a key that is not a function', { key: 'bgg:' }],
    ])('rejects %s', (_label, cache) => {
        const create = () => build({ fetch: mockFetch(), cache: cache as unknown as CacheOptions });

        expect(create).toThrow(BggValidationError);
        expect(create).toThrow(/cache/);
    });

    it.each([
        ['false', false],
        ['{}', {}],
        ['a full config', { adapter: new MemoryCache(), ttlMs: 0, key: (url: string) => url }],
    ])('accepts %s', (_label, cache) => {
        expect(() => build({ fetch: mockFetch(), cache: cache as CacheOptions | false })).not.toThrow();
    });
});

describe('unstorage compatibility', () => {
    it("an object typed as unstorage's Storage is assignable to CacheAdapter", () => {
        // The relevant part of unstorage's `Storage` (v1), declared inline so
        // the package is not a dependency. Compilation is the assertion.
        type StorageValue = null | string | number | boolean | object;
        type TransactionOptions = Record<string, any>;
        interface Storage<T extends StorageValue = StorageValue> {
            hasItem(key: string, opts?: TransactionOptions): Promise<boolean>;
            getItem<U extends T>(key: string, opts?: TransactionOptions): Promise<U | null>;
            setItem<U extends T>(key: string, value: U, opts?: TransactionOptions): Promise<void>;
            removeItem(key: string, opts?: (TransactionOptions & { removeMeta?: boolean }) | boolean): Promise<void>;
            getKeys(base?: string, opts?: TransactionOptions): Promise<string[]>;
            clear(base?: string, opts?: TransactionOptions): Promise<void>;
            dispose(): Promise<void>;
        }

        const storage = {} as Storage;
        const adapter: CacheAdapter = storage;
        const options: CacheOptions = { adapter: storage };

        expect(adapter).toBe(options.adapter);
    });
});
