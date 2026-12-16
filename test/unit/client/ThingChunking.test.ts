import { BggClient } from '../../../src/master';
import { mockFetch, rejectionOf, response } from '../utils/fetchMock';

const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** A fetch that answers a /thing call with one <item> per requested id. */
const thingFetch = () =>
    mockFetch(() => Promise.resolve(response()));

function thingServer() {
    const fetch = jest.fn(async (url: string) => {
        const requested = (new URL(url).searchParams.get('id') ?? '').split(',').filter(Boolean);
        const items = requested
            .map((id) => `<item type="boardgame" id="${id}"><name type="primary" value="G${id}"/></item>`)
            .join('');
        return response({ body: `<?xml version="1.0" encoding="utf-8"?><items>${items}</items>` });
    });
    return fetch;
}

const idsIn = (fetch: jest.Mock, call: number) =>
    (new URL(fetch.mock.calls[call][0]).searchParams.get('id') ?? '').split(',').filter(Boolean);

const make = (fetch: any) => BggClient.Create({ fetch, apiKey: 'k', timeoutMs: 0, throttle: false });

describe('/thing chunking', () => {
    it('splits a 45-id query into 20/20/5 and returns 45 items', async () => {
        const fetch = thingServer();
        const items = await make(fetch).thing.query({ id: ids(45) });
        expect(fetch).toHaveBeenCalledTimes(3);
        expect([0, 1, 2].map((i) => idsIn(fetch, i).length)).toEqual([20, 20, 5]);
        expect(items).toHaveLength(45);
    });

    it('does not split a 20-id query', async () => {
        const fetch = thingServer();
        await make(fetch).thing.query({ id: ids(20) });
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('queryWithProgress caps a larger limit at 20', async () => {
        const fetch = thingServer();
        const sizes: number[] = [];
        await make(fetch).thing.queryWithProgress({ id: ids(45) }, { limit: 50 }, (p) => sizes.push(p.data.length));
        expect(sizes).toEqual([20, 20, 5]);
    });

    it('queryWithProgress honours a smaller limit', async () => {
        const fetch = thingServer();
        const sizes: number[] = [];
        await make(fetch).thing.queryWithProgress({ id: ids(12) }, { limit: 5 }, (p) => sizes.push(p.data.length));
        expect(sizes).toEqual([5, 5, 2]);
    });

    it('queryWithProgress defaults the page size to 20', async () => {
        const fetch = thingServer();
        const sizes: number[] = [];
        await make(fetch).thing.queryWithProgress({ id: ids(45) }, {}, (p) => sizes.push(p.data.length));
        expect(sizes).toEqual([20, 20, 5]);
    });

    it('family keeps its limit of 1', async () => {
        const fetch = thingFetch();
        const pages: number[] = [];
        await make(fetch).family.queryWithProgress({ id: [1, 2, 3] }, { limit: 50 }, (p) => pages.push(p.current));
        expect(fetch).toHaveBeenCalledTimes(3);
        expect(pages).toEqual([1, 2, 3]);
    });
});

describe('progress limit validation', () => {
    it.each([0, -1, 1.5, NaN])('rejects limit %p with kind validation before any fetch', async (limit) => {
        const fetch = thingServer();
        const err = await rejectionOf<any>(make(fetch).thing.queryWithProgress({ id: [1, 2] }, { limit }, () => undefined));
        expect(err.kind).toBe('validation');
        expect(fetch).not.toHaveBeenCalled();
    });
});

describe('duplicate ids are removed before chunking', () => {
    it('40 copies of one id make one request with that id once', async () => {
        const fetch = thingServer();
        const items = await make(fetch).thing.query({ id: Array(40).fill(7) });
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(idsIn(fetch, 0)).toEqual(['7']);
        expect(items).toHaveLength(1);
    });

    it('25 distinct ids among 45 make two requests, in first-seen order', async () => {
        const fetch = thingServer();
        const request = [...ids(25), ...ids(20)];
        const items = await make(fetch).thing.query({ id: request });
        expect(fetch).toHaveBeenCalledTimes(2);
        expect([...idsIn(fetch, 0), ...idsIn(fetch, 1)]).toEqual(ids(25).map(String));
        expect(items.map((i) => i.id)).toEqual(ids(25));
    });

    it('queryWithProgress pages the distinct ids', async () => {
        const fetch = thingServer();
        const pages: number[][] = [];
        await make(fetch).thing.queryWithProgress({ id: [1, 1, 2, 2, 3] }, { limit: 2 }, ({ data }) => {
            pages.push(data.map((d) => d.id));
        });
        expect(pages).toEqual([[1, 2], [3]]);
    });
});
