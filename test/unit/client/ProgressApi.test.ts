import { BggClient } from '../../../src/master';
import { BggClientError } from '../../../src/errors';
import { mockFetch, rejectionOf, sentHeaders } from '../utils/fetchMock';

const make = (fetch = mockFetch()) =>
    BggClient.Create({ fetch, apiKey: 'k', timeoutMs: 0, throttle: false, retry: { networkError: { maxAttempts: 0 } } });

describe('queryWithProgress', () => {
    it('keeps the 0.x call shape ({ limit }, handler)', async () => {
        const fetch = mockFetch();
        const seen: number[] = [];
        await make(fetch).thing.queryWithProgress({ id: [1, 2, 3] }, { limit: 2 }, (p) => seen.push(p.current));
        expect(seen).toEqual([1, 2]);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('accepts a per-call apiKey', async () => {
        const fetch = mockFetch();
        await make(fetch).thing.queryWithProgress({ id: [1] }, { limit: 10, apiKey: 'u2' }, () => undefined);
        expect(sentHeaders(fetch).Authorization).toBe('Bearer u2');
    });

    it('lets an onProgress error propagate unchanged and stops paging', async () => {
        const fetch = mockFetch();
        const mine = new Error('mine');
        const err = await rejectionOf(make(fetch).thing.queryWithProgress({ id: [1, 2, 3] }, { limit: 1 }, () => { throw mine; }));
        expect(err).toBe(mine);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('still wraps fetch errors in BggClientError', async () => {
        const client = make(mockFetch(() => Promise.reject(new TypeError('socket'))));
        const err = await rejectionOf(client.thing.queryWithProgress({ id: [1] }, {}, () => undefined));
        expect(err).toBeInstanceOf(BggClientError);
    });
});

describe('removals', () => {
    it('progressHandler is gone at runtime and in types', () => {
        const client = make();
        expect('progressHandler' in client.thing).toBe(false);
        // @ts-expect-error progressHandler was removed
        expect(client.thing.progressHandler).toBeUndefined();
    });

    it('forumlist has query only', () => {
        const client = make();
        expect('queryWithProgress' in client.forumlist).toBe(false);
        // @ts-expect-error forumlist has no queryWithProgress
        expect(client.forumlist.queryWithProgress).toBeUndefined();
    });
});
