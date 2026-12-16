import type { FetchLike, FetchResponseLike } from '../../../src/fetcher';

/** A minimal hot-items body: parses to an empty list. */
export const EMPTY_HOT_XML =
    '<?xml version="1.0" encoding="utf-8"?><items termsofuse="https://boardgamegeek.com/xmlapi/termsofuse"></items>';

export function response(opts: {
    status?: number;
    ok?: boolean;
    body?: string;
    headers?: Record<string, string>;
} = {}): FetchResponseLike {
    const status = opts.status ?? 200;
    return {
        status,
        ok: opts.ok ?? (status >= 200 && status < 300),
        headers: { get: (name: string) => opts.headers?.[name] ?? null },
        text: () => Promise.resolve(opts.body ?? EMPTY_HOT_XML),
    };
}

export type FetchMock = jest.Mock<Promise<FetchResponseLike>, Parameters<FetchLike>>;

/** A `fetch` that answers every call with `respond()` (default: 200 with an empty hot list). */
export function mockFetch(respond: () => Promise<FetchResponseLike> = () => Promise.resolve(response())): FetchMock {
    return jest.fn<Promise<FetchResponseLike>, Parameters<FetchLike>>(respond);
}

/** A `fetch` whose promise never settles and ignores its signal. */
export function hangingFetch(): FetchMock {
    return jest.fn<Promise<FetchResponseLike>, Parameters<FetchLike>>(() => new Promise<FetchResponseLike>(() => undefined));
}

/** The headers object passed to the n-th fetch call. */
export function sentHeaders(fetch: FetchMock, call = 0): Record<string, string> {
    return fetch.mock.calls[call][1].headers;
}

/** Header names of the n-th fetch call, lower-cased. */
export function sentHeaderNames(fetch: FetchMock, call = 0): string[] {
    return Object.keys(sentHeaders(fetch, call)).map((name) => name.toLowerCase());
}

/** Resolves to the rejection reason of `promise`; fails if it resolves. */
export async function rejectionOf<T = unknown>(promise: Promise<unknown>): Promise<T> {
    try {
        await promise;
    } catch (err) {
        return err as T;
    }
    throw new Error('expected the promise to reject');
}
