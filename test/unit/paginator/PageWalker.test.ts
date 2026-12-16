import { BggClient } from '../../../src/master';
import { BggAbortError, BggValidationError } from '../../../src/errors';
import { mockFetch, rejectionOf, response } from '../utils/fetchMock';

const xml = (inner: string) => `<?xml version="1.0" encoding="utf-8"?>${inner}`;

const playsPage = (from: number, count: number, total: number, page: number) =>
    xml(`<plays username="u" userid="1" total="${total}" page="${page}">${
        Array.from({ length: count }, (_, i) => `<play id="${from + i}" date="2020-01-01" quantity="1" length="1" incomplete="0" nowinstats="0" location=""><item name="G" objecttype="thing" objectid="1"/></play>`).join('')
    }</plays>`);

const guildPage = (from: number, count: number, total: number, page: number) =>
    xml(`<guild id="1" name="G" created="Fri, 13 Apr 2012 00:52:33 +0000"><members count="${total}" page="${page}">${
        Array.from({ length: count }, (_, i) => `<member name="m${from + i}" date="Thu, 26 Nov 2015 21:18:42 +0000"/>`).join('')
    }</members></guild>`);

const forumPage = (from: number, count: number, total: number) =>
    xml(`<forum id="19" title="F" numthreads="${total}" numposts="1"><threads>${
        Array.from({ length: count }, (_, i) => `<thread id="${from + i}" subject="s" author="a" numarticles="1" postdate="Sat, 15 Jan 2022 11:51:28 +0000" lastpostdate="Sat, 15 Jan 2022 17:12:38 +0000"/>`).join('')
    }</threads></forum>`);

/** Answers by the `page` query parameter (default 1). */
const paged = (pages: Record<number, string>) =>
    jest.fn(async (url: string) => {
        const page = Number(new URL(url).searchParams.get('page') ?? '1');
        return response({ body: pages[page] });
    });

type Fetch = ReturnType<typeof paged>;

const make = (fetch: Fetch | ReturnType<typeof mockFetch>, extra: object = {}) =>
    BggClient.Create({ fetch: fetch as any, apiKey: 'k', timeoutMs: 0, throttle: false, retry: { networkError: { maxAttempts: 0 } }, ...extra });

const collect = async <T>(it: AsyncIterable<T>) => {
    const out: T[] = [];
    for await (const x of it) out.push(x);
    return out;
};

const pagesOf = (fetch: Fetch) => fetch.mock.calls.map(([url]) => new URL(url).searchParams.get('page'));

describe('plays.iterate', () => {
    const threePages = () => paged({ 1: playsPage(1, 100, 250, 1), 2: playsPage(101, 100, 250, 2), 3: playsPage(201, 50, 250, 3) });

    it('yields every play once, in order, across 3 pages', async () => {
        const fetch = threePages();
        const ids = (await collect(make(fetch).plays.iterate({ username: 'u' }))).map((p) => p.id);
        expect(ids).toEqual(Array.from({ length: 250 }, (_, i) => i + 1));
        expect(pagesOf(fetch)).toEqual(['1', '2', '3']);
    });

    it('stops when total is reached even if the last page is full', async () => {
        const fetch = paged({ 1: playsPage(1, 100, 200, 1), 2: playsPage(101, 100, 200, 2) });
        expect(await make(fetch).plays.queryAll({ username: 'u' })).toHaveLength(200);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('maxPages: 1 fetches page 1 only', async () => {
        const fetch = threePages();
        expect(await make(fetch).plays.queryAll({ username: 'u' }, { maxPages: 1 })).toHaveLength(100);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('starts at request.page', async () => {
        const fetch = threePages();
        const all = await make(fetch).plays.queryAll({ username: 'u', page: 2 });
        expect(all[0].id).toBe(101);
        expect(all).toHaveLength(150);
        expect(pagesOf(fetch)).toEqual(['2', '3']);
    });

    it('an empty first page yields nothing', async () => {
        const fetch = paged({ 1: playsPage(1, 0, 0, 1) });
        expect(await make(fetch).plays.queryAll({ username: 'u' })).toEqual([]);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('breaking out of for await fetches no further pages', async () => {
        const fetch = threePages();
        for await (const play of make(fetch).plays.iterate({ username: 'u' })) {
            if (play.id === 1) break;
        }
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('abort after the first page rejects with kind aborted', async () => {
        const controller = new AbortController();
        const fetch = threePages();
        const it = make(fetch).plays.iterate({ username: 'u' }, { signal: controller.signal });
        const run = (async () => {
            for await (const play of it) {
                if (play.id === 100) controller.abort();
            }
        })();
        const err = await rejectionOf<BggAbortError>(run);
        expect(err).toBeInstanceOf(BggAbortError);
        expect(err.kind).toBe('aborted');
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('queryAll equals the collected iterate output', async () => {
        const a = await collect(make(threePages()).plays.iterate({ username: 'u' }));
        const b = await make(threePages()).plays.queryAll({ username: 'u' });
        expect(b).toEqual(a);
    });

    it('applies per-page request validation', async () => {
        const fetch = threePages();
        const err = await rejectionOf(make(fetch).plays.queryAll({} as any));
        expect(err).toBeInstanceOf(BggValidationError);
        expect(fetch).not.toHaveBeenCalled();
    });

    it.each([0, -1, 1.5, NaN, '2' as any])('maxPages %p is a validation error before any fetch', async (maxPages) => {
        const fetch = threePages();
        const err = await rejectionOf<BggValidationError>(make(fetch).plays.queryAll({ username: 'u' }, { maxPages }));
        expect(err).toBeInstanceOf(BggValidationError);
        expect(err.kind).toBe('validation');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('client.play is still the same object as client.plays', () => {
        const client = make(threePages());
        expect(client.play).toBe(client.plays);
        expect(typeof client.play.iterate).toBe('function');
    });

    it('goes through the cache for every page', async () => {
        const fetch = threePages();
        const client = make(fetch, { cache: {} });
        await client.plays.queryAll({ username: 'u' });
        await client.plays.queryAll({ username: 'u' });
        expect(fetch).toHaveBeenCalledTimes(3);
    });
});

describe('guild.iterate', () => {
    it('walks members across pages, forcing members=1', async () => {
        const fetch = paged({ 1: guildPage(1, 25, 40, 1), 2: guildPage(26, 15, 40, 2) });
        const names = (await collect(make(fetch).guild.iterate({ id: 1 }))).map((m) => m.name);
        expect(names).toEqual(Array.from({ length: 40 }, (_, i) => `m${i + 1}`));
        for (const [url] of fetch.mock.calls) expect(new URL(url).searchParams.get('members')).toBe('1');
        expect(pagesOf(fetch)).toEqual(['1', '2']);
    });

    it('stops at count even when the last page is full', async () => {
        const fetch = paged({ 1: guildPage(1, 25, 50, 1), 2: guildPage(26, 25, 50, 2) });
        expect(await make(fetch).guild.queryAll({ id: 1 })).toHaveLength(50);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('an unknown guild (undefined page) yields nothing', async () => {
        const fetch = paged({ 1: xml(`<error message='Not Found' />`) });
        expect(await make(fetch).guild.queryAll({ id: 999 })).toEqual([]);
    });
});

describe('forum.iterate', () => {
    it('walks threads across 2 pages', async () => {
        const fetch = paged({ 1: forumPage(1, 50, 70), 2: forumPage(51, 20, 70) });
        const all = await make(fetch).forum.queryAll({ id: 19 });
        expect(all.map((t) => t.id)).toEqual(Array.from({ length: 70 }, (_, i) => i + 1));
    });

    it('stops at numthreads even when the last page is full', async () => {
        const fetch = paged({ 1: forumPage(1, 50, 50), 2: forumPage(51, 50, 50) });
        expect(await make(fetch).forum.queryAll({ id: 19 })).toHaveLength(50);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('an undefined forum page (no id) yields nothing', async () => {
        const fetch = paged({ 1: xml(`<forum termsofuse="x"></forum>`) });
        expect(await make(fetch).forum.queryAll({ id: 999 })).toEqual([]);
    });

    it("an unknown guild (BGG's root <error>) yields nothing", async () => {
        const fetch = paged({ 1: xml(`<error message='Not Found' />`) });
        expect(await make(fetch).guild.queryAll({ id: 999 })).toEqual([]);
    });
});

describe('hard stop', () => {
    const same = (body: string) => jest.fn(async (_url: string) => response({ body }));

    it('undefined total + the same full page forever: yields that page once and ends', async () => {
        const body = playsPage(1, 100, 0, 1).replace(' total="0"', '');
        const fetch = same(body);
        const all = await make(fetch).plays.queryAll({ username: 'u' });
        expect(all).toHaveLength(100);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('overstated total + repeated pages ends', async () => {
        const fetch = same(forumPage(1, 50, 100000));
        expect(await make(fetch).forum.queryAll({ id: 19 })).toHaveLength(50);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('overstated guild count + repeated pages ends', async () => {
        const fetch = same(guildPage(1, 25, 100000, 1));
        expect(await make(fetch).guild.queryAll({ id: 1 })).toHaveLength(25);
    });

    it('compares the whole id list, not the first item', async () => {
        const mixed = playsPage(1, 100, 0, 1).replace(' total="0"', '');
        const second = mixed.replace('id="100"', 'id="999"');
        const fetch = paged({ 1: mixed, 2: second, 3: playsPage(1000, 5, 0, 3) });
        expect(await make(fetch).plays.queryAll({ username: 'u' })).toHaveLength(205);
    });

    it('maxPages is validated at the iterate() call, before any fetch', () => {
        const fetch = paged({});
        expect(() => make(fetch).plays.iterate({ username: 'u' }, { maxPages: 0 })).toThrow(BggValidationError);
        expect(fetch).not.toHaveBeenCalled();
    });
});
