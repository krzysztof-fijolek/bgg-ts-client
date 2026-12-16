import { BggClient } from '../../../src/master';
import { BGG_API_BASE_URL } from '../../../src/constants';
import { BggClientError, BggValidationError } from '../../../src/errors';
import { IntervalLimiter } from '../../../src/fetcher/concrete/IntervalLimiter';
import type { Limiter } from '../../../src/fetcher/concrete/IntervalLimiter';
import { ThrottlingFetcher } from '../../../src/fetcher/concrete/ThrottlingFetcher';
import { getDefaultLimiter } from '../../../src/fetcher/defaultLimiters';
import type { IFetcher } from '../../../src/fetcher/interface';
import type { RequestOptions } from '../../../src/client/dto/RequestOptions';
import type { BggClientOptions } from '../../../src/client/dto/BggClientOptions';
import { mockFetch, rejectionOf, response } from '../utils/fetchMock';

const LIMITERS = Symbol.for('bgg-ts-client.limiters');
const hot = { type: 'boardgame' as const };

/** The real setImmediate: fake timers replace only the global one. */
const realSetImmediate: (callback: () => void) => unknown = jest.requireActual('timers').setImmediate;
const flush = () => new Promise<void>((resolve) => realSetImmediate(resolve));

/**
 * The runAllTimersAndFlush pattern (Jest 27 has no async timer advance), one
 * timer at a time: every promise chain settles before the clock moves on, so
 * Date.now() inside a fetch is the moment that request was dispatched.
 */
async function runAllTimersAndFlush(): Promise<void> {
    for (let i = 0; i < 1000; i++) {
        await flush();
        if (jest.getTimerCount() === 0) return;
        jest.advanceTimersToNextTimer();
    }
    throw new Error('timers never settled');
}

let t0: number;
const elapsed = () => Date.now() - t0;

/** A fetch that records when each request was dispatched, relative to t0. */
function timedFetch(times: number[]) {
    return mockFetch(() => {
        times.push(elapsed());
        return Promise.resolve(response());
    });
}

/** A client with no timeout; `throttle` stays as given (omitted = the shared default). */
const build = (options: BggClientOptions) => BggClient.Create({ apiKey: 'k', timeoutMs: 0, ...options });

beforeEach(() => {
    jest.useFakeTimers('modern');
    t0 = Date.now();
});

afterEach(() => {
    jest.useRealTimers();
    delete (globalThis as Record<symbol, unknown>)[LIMITERS];
});

describe('IntervalLimiter', () => {
    it('spaces request starts by minIntervalMs (FIFO)', async () => {
        const limiter = new IntervalLimiter({ minIntervalMs: 100 });
        const times: Array<[number, number]> = [];
        const all = [0, 1, 2, 3, 4].map((n) => limiter.acquire().then(() => times.push([n, elapsed()])));

        await runAllTimersAndFlush();
        await Promise.all(all);

        expect(times).toEqual([[0, 0], [1, 100], [2, 200], [3, 300], [4, 400]]);
    });

    it('defaults to 500 ms', async () => {
        const limiter = new IntervalLimiter();
        const times: number[] = [];
        const all = [0, 1].map(() => limiter.acquire().then(() => times.push(elapsed())));

        await runAllTimersAndFlush();
        await Promise.all(all);

        expect(times).toEqual([0, 500]);
    });

    it('pause(1000) pushes the next dispatch to at least now + 1000', async () => {
        const limiter = new IntervalLimiter({ minIntervalMs: 100 });
        await limiter.acquire();
        limiter.pause(1000);
        const times: number[] = [];
        const next = limiter.acquire().then(() => times.push(elapsed()));

        await runAllTimersAndFlush();
        await next;

        expect(times[0]).toBeGreaterThanOrEqual(1000);
    });

    it('pause also delays a request that is already queued', async () => {
        const limiter = new IntervalLimiter({ minIntervalMs: 100 });
        await limiter.acquire();
        const times: number[] = [];
        const queued = limiter.acquire().then(() => times.push(elapsed()));
        limiter.pause(1000);

        await runAllTimersAndFlush();
        await queued;

        expect(times).toEqual([1000]);
    });

    it('a pause shorter than the interval does not shorten it', async () => {
        const limiter = new IntervalLimiter({ minIntervalMs: 500 });
        await limiter.acquire();
        limiter.pause(10);
        const times: number[] = [];
        const next = limiter.acquire().then(() => times.push(elapsed()));

        await runAllTimersAndFlush();
        await next;

        expect(times).toEqual([500]);
    });

    it('abort while queued: rejects with the reason, removes the waiter, and keeps serving the rest', async () => {
        const limiter = new IntervalLimiter({ minIntervalMs: 100 });
        const controller = new AbortController();
        const reason = new Error('stop');
        const times: Array<[number, number]> = [];
        const at = (n: number) => () => times.push([n, elapsed()]);

        const first = limiter.acquire().then(at(1));
        const second = limiter.acquire().then(at(2));
        const third = rejectionOf(limiter.acquire(controller.signal));
        const fourth = limiter.acquire().then(at(4));
        setTimeout(() => controller.abort(reason), 50);

        await runAllTimersAndFlush();

        expect(await third).toBe(reason);
        await Promise.all([first, second, fourth]);
        expect(times).toEqual([[1, 0], [2, 100], [4, 200]]);
    });

    it('an aborted last waiter leaves no timer behind', async () => {
        const limiter = new IntervalLimiter({ minIntervalMs: 100 });
        const controller = new AbortController();
        await limiter.acquire();
        const queued = limiter.acquire(controller.signal);
        controller.abort();

        await expect(queued).rejects.toMatchObject({ name: 'AbortError' });
        expect(jest.getTimerCount()).toBe(0);
    });

    it('rejects at once with an already-aborted signal and takes no slot', async () => {
        const limiter = new IntervalLimiter({ minIntervalMs: 100 });
        const controller = new AbortController();
        const reason = new Error('gone');
        controller.abort(reason);

        await expect(limiter.acquire(controller.signal)).rejects.toBe(reason);
        const times: number[] = [];
        const next = limiter.acquire().then(() => times.push(elapsed()));
        await runAllTimersAndFlush();
        await next;

        expect(times).toEqual([0]);
    });

    it.each([-1, NaN, Infinity, '5'])('rejects minIntervalMs %p', (bad) => {
        expect(() => new IntervalLimiter({ minIntervalMs: bad as number })).toThrow(BggValidationError);
        expect(() => new IntervalLimiter({ minIntervalMs: bad as number })).toThrow(/minIntervalMs/);
    });
});

describe('ThrottlingFetcher', () => {
    class Inner implements IFetcher<string, string> {
        readonly baseUrl = 'https://proxy.example.com';
        constructor(private readonly results: Array<() => Promise<string>>) {}
        calls = 0;
        doFetch(): Promise<string> {
            return this.results[this.calls++]();
        }
    }

    it('calls the release once per attempt, including after a failed attempt', async () => {
        const release = jest.fn();
        const limiter: Limiter = { acquire: jest.fn(() => Promise.resolve(release)) };
        let fail!: (err: Error) => void;
        const inner = new Inner([
            () => new Promise<string>((_, reject) => { fail = reject; }),
            () => Promise.resolve('<x/>'),
        ]);
        const fetcher = new ThrottlingFetcher(inner, limiter);

        const failed = fetcher.doFetch('q', {});
        await flush();
        expect(release).not.toHaveBeenCalled();
        fail(new Error('boom'));
        await expect(failed).rejects.toThrow('boom');
        expect(release).toHaveBeenCalledTimes(1);

        await expect(fetcher.doFetch('q', {})).resolves.toBe('<x/>');
        expect(release).toHaveBeenCalledTimes(2);
        expect(limiter.acquire).toHaveBeenCalledTimes(2);
    });

    it('works with a limiter whose acquire resolves to nothing', async () => {
        const fetcher = new ThrottlingFetcher(new Inner([() => Promise.resolve('<x/>')]), { acquire: () => Promise.resolve() });

        await expect(fetcher.doFetch('q', {})).resolves.toBe('<x/>');
    });

    it('passes one signal to acquire that aborts with either the call or the client signal', async () => {
        const seen: Array<AbortSignal | undefined> = [];
        const limiter: Limiter = { acquire: (signal) => { seen.push(signal); return new Promise(() => undefined); } };
        const client = new AbortController();
        const call = new AbortController();
        const fetcher = new ThrottlingFetcher(new Inner([]), limiter, { signal: client.signal });

        void fetcher.doFetch('q', { signal: call.signal } as RequestOptions);
        void fetcher.doFetch('q', {});
        call.abort('call');
        client.abort('client');

        expect(seen[0]?.aborted).toBe(true);
        expect((seen[0] as { reason?: unknown }).reason).toBe('call');
        expect(seen[1]?.aborted).toBe(true);
        expect((seen[1] as { reason?: unknown }).reason).toBe('client');
    });

    it('does not call the inner fetcher when acquire rejects', async () => {
        const inner = new Inner([() => Promise.resolve('<x/>')]);
        const fetcher = new ThrottlingFetcher(inner, { acquire: () => Promise.reject(new Error('aborted')) });

        await expect(fetcher.doFetch('q', {})).rejects.toThrow('aborted');
        expect(inner.calls).toBe(0);
    });
});

describe('the throttle option', () => {
    it('abort while queued: the 3rd waiter rejects with kind aborted; the 4th still dispatches at 200', async () => {
        const times: number[] = [];
        const client = build({ fetch: timedFetch(times), throttle: { minIntervalMs: 100 } });
        const controller = new AbortController();

        const first = client.hot.query(hot);
        const second = client.hot.query(hot);
        const third = rejectionOf<BggClientError>(client.hot.query(hot, { signal: controller.signal }));
        const fourth = client.hot.query(hot);
        setTimeout(() => controller.abort(), 50);

        await runAllTimersAndFlush();

        const err = await third;
        expect(err).toBeInstanceOf(BggClientError);
        expect(err.kind).toBe('aborted');
        await Promise.all([first, second, fourth]);
        expect(times).toEqual([0, 100, 200]);
    });

    it('a client-wide abort also cancels a queued call', async () => {
        const times: number[] = [];
        const controller = new AbortController();
        const client = build({ fetch: timedFetch(times), throttle: { minIntervalMs: 100 }, signal: controller.signal });

        const first = client.hot.query(hot);
        const second = rejectionOf<BggClientError>(client.hot.query(hot));
        await flush();
        controller.abort();
        await runAllTimersAndFlush();

        await first;
        expect((await second).kind).toBe('aborted');
        expect(times).toEqual([0]);
    });

    it('throttles every attempt, retries included, and releases after each', async () => {
        const release = jest.fn();
        const limiter: Limiter = { acquire: jest.fn(() => Promise.resolve(release)) };
        let n = 0;
        const fetch = mockFetch(() => Promise.resolve(n++ === 0 ? response({ status: 500, body: 'oops' }) : response()));
        const client = build({ fetch, throttle: limiter, retry: { serverError: { baseDelayMs: 1, maxDelayMs: 1 } } });

        const done = client.hot.query(hot);
        await runAllTimersAndFlush();
        await done;

        expect(fetch).toHaveBeenCalledTimes(2);
        expect(limiter.acquire).toHaveBeenCalledTimes(2);
        expect(release).toHaveBeenCalledTimes(2);
    });

    it('pauses the limiter for the wait before a rate-limited retry', async () => {
        const pause = jest.fn();
        const limiter: Limiter = { acquire: () => Promise.resolve(), pause };
        let n = 0;
        const fetch = mockFetch(() =>
            Promise.resolve(n++ === 0 ? response({ status: 429, headers: { 'Retry-After': '2' } }) : response()),
        );
        const client = build({ fetch, throttle: limiter, retry: { rateLimited: { baseDelayMs: 1, maxDelayMs: 1 } } });

        const done = client.hot.query(hot);
        await runAllTimersAndFlush();
        await done;

        expect(pause).toHaveBeenCalledTimes(1);
        expect(pause).toHaveBeenCalledWith(2000);
    });

    it('does not pause the limiter for a server-error retry', async () => {
        const pause = jest.fn();
        const limiter: Limiter = { acquire: () => Promise.resolve(), pause };
        let n = 0;
        const fetch = mockFetch(() => Promise.resolve(n++ === 0 ? response({ status: 500 }) : response()));
        const client = build({ fetch, throttle: limiter, retry: { serverError: { baseDelayMs: 1, maxDelayMs: 1 } } });

        const done = client.hot.query(hot);
        await runAllTimersAndFlush();
        await done;

        expect(pause).not.toHaveBeenCalled();
    });

    it('throttle: false → no delay', async () => {
        const times: number[] = [];
        const client = build({ fetch: timedFetch(times), throttle: false });

        await Promise.all([client.hot.query(hot), client.hot.query(hot), client.hot.query(hot)]);

        expect(times).toEqual([0, 0, 0]);
        expect(jest.getTimerCount()).toBe(0);
    });

    it('default limiter shared across clients: two Create() clients are 500 ms apart in total', async () => {
        const times: number[] = [];
        const fetch = timedFetch(times);
        const a = build({ fetch });
        const b = build({ fetch });

        const all = [a.hot.query(hot), b.hot.query(hot)];
        await runAllTimersAndFlush();
        await Promise.all(all);

        expect(times).toEqual([0, 500]);
    });

    it('shares the default limiter per normalized baseUrl', async () => {
        const times: number[] = [];
        const fetch = timedFetch(times);
        const a = build({ fetch, baseUrl: 'https://proxy.example.com/bgg/' });
        const b = build({ fetch, baseUrl: 'https://proxy.example.com/bgg' });

        const all = [a.hot.query(hot), b.hot.query(hot)];
        await runAllTimersAndFlush();
        await Promise.all(all);

        expect(times).toEqual([0, 500]);
    });

    it('does not serialize clients with different baseUrls against each other', async () => {
        const times: number[] = [];
        const fetch = timedFetch(times);
        const a = build({ fetch, baseUrl: 'https://proxy-a.example.com' });
        const b = build({ fetch, baseUrl: 'https://proxy-b.example.com' });

        const all = [a.hot.query(hot), b.hot.query(hot)];
        await runAllTimersAndFlush();
        await Promise.all(all);

        expect(times).toEqual([0, 0]);
    });

    it('throttle: { minIntervalMs: 100 } → a private limiter, not shared', async () => {
        const times: number[] = [];
        const fetch = timedFetch(times);
        const a = build({ fetch, throttle: { minIntervalMs: 100 } });
        const b = build({ fetch, throttle: { minIntervalMs: 100 } });
        const shared = build({ fetch });

        const all = [a.hot.query(hot), a.hot.query(hot), b.hot.query(hot), shared.hot.query(hot)];
        await runAllTimersAndFlush();
        await Promise.all(all);

        expect(times.sort((x, y) => x - y)).toEqual([0, 0, 0, 100]);
    });

    it('one IntervalLimiter passed to two clients is shared', async () => {
        const times: number[] = [];
        const fetch = timedFetch(times);
        const limiter = new IntervalLimiter({ minIntervalMs: 100 });
        const a = build({ fetch, throttle: limiter });
        const b = build({ fetch, throttle: limiter, baseUrl: 'https://proxy.example.com' });

        const all = [a.hot.query(hot), b.hot.query(hot)];
        await runAllTimersAndFlush();
        await Promise.all(all);

        expect(times).toEqual([0, 100]);
    });

    it('keeps the default limiters in a Map on the global symbol, created lazily', () => {
        expect((globalThis as Record<symbol, unknown>)[LIMITERS]).toBeUndefined();

        build({ fetch: mockFetch() });
        const map = (globalThis as Record<symbol, unknown>)[LIMITERS];

        expect(map).toBeInstanceOf(Map);
        expect((map as Map<string, Limiter>).get(BGG_API_BASE_URL)).toBeInstanceOf(IntervalLimiter);
        expect(getDefaultLimiter(BGG_API_BASE_URL)).toBe((map as Map<string, Limiter>).get(BGG_API_BASE_URL));
    });

    it.each([
        'https://BoardGameGeek.com/xmlapi2',
        'https://boardgamegeek.com:443/xmlapi2',
        'HTTPS://boardgamegeek.com/xmlapi2/',
    ])('%s shares the default queue of the canonical base URL', (variant) => {
        expect(getDefaultLimiter(variant)).toBe(getDefaultLimiter(BGG_API_BASE_URL));
        expect([...((globalThis as Record<symbol, unknown>)[LIMITERS] as Map<string, Limiter>).keys()])
            .toEqual([BGG_API_BASE_URL]);
    });

    it('a different path or host keeps its own queue', () => {
        const base = getDefaultLimiter(BGG_API_BASE_URL);
        expect(getDefaultLimiter('https://boardgamegeek.com/XMLAPI2')).not.toBe(base);
        expect(getDefaultLimiter('https://www.boardgamegeek.com/xmlapi2')).not.toBe(base);
    });

    it('reuses a limiter another copy of the package put on the global map', async () => {
        const acquire = jest.fn(() => Promise.resolve());
        (globalThis as Record<symbol, unknown>)[LIMITERS] = new Map([[BGG_API_BASE_URL, { acquire }]]);

        await build({ fetch: mockFetch() }).hot.query(hot);

        expect(acquire).toHaveBeenCalledTimes(1);
    });
});
