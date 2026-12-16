import { validateRequest } from '../../../src/query/validateRequest';
import { BggValidationError } from '../../../src/errors';
import { BggClient } from '../../../src/master';
import { mockFetch, rejectionOf } from '../utils/fetchMock';

const rejects = (endpoint: string, request: Record<string, unknown>) => {
    try {
        validateRequest(endpoint, request);
    } catch (e) {
        expect(e).toBeInstanceOf(BggValidationError);
        expect((e as BggValidationError).kind).toBe('validation');
        return;
    }
    throw new Error(`expected ${endpoint} ${JSON.stringify(request)} to be rejected`);
};

describe('validateRequest', () => {
    describe.each(['thing', 'family', 'forumlist', 'forum', 'thread', 'guild'])('%s', (endpoint) => {
        it('rejects a missing id', () => {
            rejects(endpoint, {});
            rejects(endpoint, { id: undefined });
        });
        it.each([0, -1, 1.5, NaN, '5', null])('rejects id %p', (id) => {
            rejects(endpoint, { id });
        });
        it('rejects an empty id array and a bad item', () => {
            rejects(endpoint, { id: [] });
            rejects(endpoint, { id: [1, 0] });
        });
        it('accepts a positive integer (and a non-empty array where the endpoint takes several ids)', () => {
            expect(() => validateRequest(endpoint, { id: 5 })).not.toThrow();
            if (endpoint === 'thing' || endpoint === 'family') {
                expect(() => validateRequest(endpoint, { id: [1, 2] })).not.toThrow();
            }
        });
    });

    describe('collection', () => {
        it('rejects a missing or empty username', () => {
            rejects('collection', {});
            rejects('collection', { username: '' });
            rejects('collection', { username: 5 });
        });
        it('rejects a bad optional id', () => {
            rejects('collection', { username: 'a', id: 0 });
            rejects('collection', { username: 'a', id: [] });
        });
        it('accepts a username with an optional valid id', () => {
            expect(() => validateRequest('collection', { username: 'a' })).not.toThrow();
            expect(() => validateRequest('collection', { username: 'a', id: [1, 2] })).not.toThrow();
        });
    });

    describe('plays', () => {
        it('rejects when neither username nor id is present', () => {
            rejects('plays', {});
            rejects('plays', { page: 1 });
            rejects('plays', { username: '' });
        });
        it('rejects an invalid id', () => {
            rejects('plays', { id: 0 });
            rejects('plays', { username: 'a', id: -3 });
        });
        it('accepts username or id', () => {
            expect(() => validateRequest('plays', { username: 'a' })).not.toThrow();
            expect(() => validateRequest('plays', { id: 7 })).not.toThrow();
        });
    });

    it('user rejects an empty or missing name', () => {
        rejects('user', {});
        rejects('user', { name: '' });
        expect(() => validateRequest('user', { name: 'a' })).not.toThrow();
    });

    it('search rejects a query that is empty after trimming', () => {
        rejects('search', {});
        rejects('search', { query: '' });
        rejects('search', { query: '   ' });
        expect(() => validateRequest('search', { query: ' a ' })).not.toThrow();
    });

    it('hot and unknown endpoints have no structural rules', () => {
        expect(() => validateRequest('hot', {})).not.toThrow();
        expect(() => validateRequest('hot', { type: 'newtype' })).not.toThrow();
    });

    it('does not check page size ranges', () => {
        expect(() => validateRequest('thing', { id: 1, pagesize: 9999 })).not.toThrow();
    });
});

describe('client-level validation', () => {
    const build = (fetch: ReturnType<typeof mockFetch>, apiKey: string | undefined = 'k') =>
        BggClient.Create({ fetch, apiKey, timeoutMs: 0, throttle: false });

    it('never calls fetch for an invalid request', async () => {
        const fetch = mockFetch();
        const client = build(fetch);
        const error = await rejectionOf<BggValidationError>(client.thing.query({ id: [] } as any));
        expect(error.kind).toBe('validation');
        await rejectionOf(client.search.query({ query: ' ' } as any));
        await rejectionOf(client.collection.query({} as any));
        expect(fetch).not.toHaveBeenCalled();
    });

    it('rejects an invalid request before paging a long id list', async () => {
        const fetch = mockFetch();
        const client = build(fetch);
        const ids = Array.from({ length: 50 }, (_, i) => i + 1).concat(0);
        const error = await rejectionOf<BggValidationError>(client.thing.query({ id: ids }));
        expect(error.kind).toBe('validation');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('rejects queryWithProgress for an invalid request', async () => {
        const fetch = mockFetch();
        const client = build(fetch);
        const error = await rejectionOf<BggValidationError>(client.thing.queryWithProgress({ id: [] } as any));
        expect(error.kind).toBe('validation');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('a structural error wins over a missing token', async () => {
        const fetch = mockFetch();
        const client = build(fetch, undefined);
        const error = await rejectionOf<BggValidationError>(client.search.query({ query: '' } as any));
        expect(error.kind).toBe('validation');
    });

    it('does not reject an unknown hot type', async () => {
        const fetch = mockFetch();
        await build(fetch).hot.query({ type: 'newtype' as any });
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('sends encoded values', async () => {
        const fetch = mockFetch();
        await build(fetch).search.query({ query: 'Ticket & Ride' });
        expect(String(fetch.mock.calls[0][0])).toContain('query=Ticket%20%26%20Ride');
    });
});

describe('tightened before 1.0 (final review)', () => {
    it.each(['forumlist', 'forum', 'thread', 'guild', 'plays'])('%s takes one id: an id array is rejected', (endpoint) => {
        rejects(endpoint, { id: [1, 2] });
        rejects(endpoint, { id: [1] });
        expect(() => validateRequest(endpoint, { id: 1 })).not.toThrow();
    });

    it.each(['thing', 'family', 'collection'])('%s still accepts an id array', (endpoint) => {
        expect(() => validateRequest(endpoint, { username: 'u', id: [1, 2] })).not.toThrow();
    });

    it.each(['thing', 'forum', 'collection', 'plays'])('%s rejects an id beyond Number.MAX_SAFE_INTEGER (sent as 1e+21)', (endpoint) => {
        rejects(endpoint, { username: 'u', id: 1e21 });
        rejects(endpoint, { username: 'u', id: Number.MAX_SAFE_INTEGER + 1 });
    });

    it('rejects a whitespace-only name or username', () => {
        rejects('user', { name: '   ' });
        rejects('collection', { username: ' ' });
        rejects('plays', { username: '\t' });
        expect(() => validateRequest('user', { name: ' a ' })).not.toThrow();
    });

    it.each([
        ['thing', { id: 1, type: 'boardgame\uD800' }],
        ['search', { query: 'x\uDC00y' }],
        ['user', { name: '\uD83D' }],
        ['collection', { username: 'u', subtype: ['boardgame', '\uDFFF'] }],
    ])('%s rejects a string with an unpaired surrogate (encodeURIComponent would throw)', (endpoint, request) => {
        rejects(endpoint, request as Record<string, unknown>);
    });

    it('accepts paired surrogates (emoji)', () => {
        expect(() => validateRequest('search', { query: 'dice 🎲' })).not.toThrow();
    });

    it.each([undefined, null, 'id=1', 5, [1]])('rejects a request that is not an object: %p', (request) => {
        rejects('thing', request as unknown as Record<string, unknown>);
        rejects('hot', request as unknown as Record<string, unknown>);
    });
});

describe('client calls with JS-level mistakes stay inside the envelope', () => {
    const build = (fetch = mockFetch()) => BggClient.Create({ fetch, apiKey: 'k', timeoutMs: 0, throttle: false });

    it('query(undefined) rejects with kind validation', async () => {
        const fetch = mockFetch();
        const client = build(fetch);
        for (const call of [
            () => client.thing.query(undefined as any),
            () => client.hot.query(undefined as any),
            () => client.plays.query(undefined as any),
            () => client.thing.queryWithProgress(undefined as any),
        ]) {
            const err = await rejectionOf<BggValidationError>(call());
            expect(err).toBeInstanceOf(BggValidationError);
        }
        expect(fetch).not.toHaveBeenCalled();
    });

    it('iterate(undefined) throws BggValidationError, and queryAll(undefined) rejects with it', async () => {
        const client = build();
        for (const paged of [client.plays, client.guild, client.forum]) {
            expect(() => paged.iterate(undefined as any)).toThrow(BggValidationError);
            await expect(paged.queryAll(undefined as any)).rejects.toBeInstanceOf(BggValidationError);
        }
    });

    it('a lone surrogate in search rejects with kind validation, not unknown', async () => {
        const err = await rejectionOf<BggValidationError>(build().search.query({ query: 'a\uD800' }));
        expect(err.kind).toBe('validation');
    });
});
