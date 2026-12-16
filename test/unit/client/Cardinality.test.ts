import * as fs from 'fs';
import * as path from 'path';
import { BggClient } from '../../../src/master';
import { BggClientError } from '../../../src/errors';
import type { BggThingDto, BggFamilyDto, BggUserDto } from '../../../src';
import { mockFetch, rejectionOf, response } from '../utils/fetchMock';

/*
 * Not-found bodies in __fixtures__/notfound/ were recorded live on 2026-12-03
 * with `yarn audit:bgg --notfound` (scripts/audit/notfound.ts). Markers:
 *   thing     HTTP 200  <items termsofuse="…"></items>                  (no <item>)
 *   thread    HTTP 200  <error message='Thread Not Found' />            (root <error>)
 *   guild     HTTP 200  <error message='Not Found' />                   (root <error>)
 *   user      HTTP 404  HTML page "404 - Page Not Found"                (no XML at all)
 *   forum     HTTP 200  HTML: the BGG home page                         (no XML at all)
 *   forumlist HTTP 200  <forums type="thing" id="999999999">…14 default forums, numthreads="0"
 * BGG gives forum and forumlist no not-found signal the client can trust; the
 * last two tests below pin what a caller sees for them.
 */
const fixture = (name: string) =>
    fs.readFileSync(path.join(__dirname, '..', '__fixtures__', name), 'utf-8');
const notFound = (endpoint: string) => fixture(path.join('notfound', `${endpoint}.xml`));

const make = (fetch: any) => BggClient.Create({ fetch, apiKey: 'k', timeoutMs: 0, throttle: false });
const answering = (body: string, status = 200) => mockFetch(() => Promise.resolve(response({ status, body })));

const xml = (inner: string) => `<?xml version="1.0" encoding="utf-8"?>${inner}`;
const thingItem = (id: number | string) => `<item type="boardgame" id="${id}"><name type="primary" value="G${id}"/></item>`;
const thingItems = (...ids: Array<number | string>) => xml(`<items>${ids.map(thingItem).join('')}</items>`);

/** Answers /thing with one <item> per requested id, ascending, whatever the request order. */
function sortingThingServer() {
    return jest.fn(async (url: string) => {
        const requested = (new URL(url).searchParams.get('id') ?? '').split(',').filter(Boolean).map(Number);
        return response({ body: thingItems(...[...new Set(requested)].sort((a, b) => a - b)) });
    });
}

describe('thing cardinality', () => {
    it('a single id resolves to one object', async () => {
        const thing = await make(answering(thingItems(13))).thing.query({ id: 13 });
        expect(Array.isArray(thing)).toBe(false);
        expect(thing?.id).toBe(13);
    });

    it('a single unknown id resolves to undefined', async () => {
        await expect(make(answering(notFound('thing'))).thing.query({ id: 999999999 })).resolves.toBeUndefined();
    });

    it('an id array leaves unknown ids out', async () => {
        const things = await make(answering(thingItems(13, 822))).thing.query({ id: [13, 999999999, 822] });
        expect(things.map((t) => t.id)).toEqual([13, 822]);
    });

    it('an id array comes back in request order, not response order', async () => {
        const things = await make(answering(thingItems(13, 822))).thing.query({ id: [822, 13] });
        expect(things.map((t) => t.id)).toEqual([822, 13]);
    });

    it('an id array of one resolves to an array', async () => {
        const things = await make(answering(thingItems(13))).thing.query({ id: [13] });
        expect(things.map((t) => t.id)).toEqual([13]);
    });

    it('keeps request order and drops duplicates across a 20-id chunk boundary', async () => {
        const fetch = sortingThingServer();
        const descending = Array.from({ length: 25 }, (_, i) => 25 - i);
        // 20 again inside the first chunk and 24 again in the second chunk.
        const requested = [...descending.slice(0, 10), 20, ...descending.slice(10), 24];
        const things = await make(fetch).thing.query({ id: requested });
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(things.map((t) => t.id)).toEqual(descending);
    });

    it('drops an item with an empty id', async () => {
        await expect(make(answering(thingItems(''))).thing.query({ id: 5 })).resolves.toBeUndefined();
    });

    it('drops an item that carries an <error> child', async () => {
        // Hand-written: the shape the spec names as a not-found marker.
        const body = xml('<items><item type="boardgame" id="5"><error message="Item not found"/></item></items>');
        await expect(make(answering(body)).thing.query({ id: [5] })).resolves.toEqual([]);
    });

    it('a root <errors> document still rejects with bgg-error', async () => {
        const body = xml('<errors><error><message>Invalid id specified</message></error></errors>');
        const err = await rejectionOf<BggClientError>(make(answering(body)).thing.query({ id: 1 }));
        expect(err.kind).toBe('bgg-error');
    });
});

describe('family cardinality', () => {
    it('a single id resolves to one object, an id array to an array', async () => {
        const body = fixture('response_family_8374.xml');
        const family = await make(answering(body)).family.query({ id: 8374 });
        expect(family?.id).toBe(8374);
        const families = await make(answering(body)).family.query({ id: [8374] });
        expect(families.map((f) => f.id)).toEqual([8374]);
    });

    it('a single unknown id resolves to undefined', async () => {
        await expect(make(answering(notFound('thing'))).family.query({ id: 999999999 })).resolves.toBeUndefined();
    });
});

describe('single-entity endpoints resolve to one object', () => {
    it('user', async () => {
        const user = await make(answering(fixture('response_user.xml'))).user.query({ name: 'mattiabanned' });
        expect(user?.name).toBe('mattiabanned');
    });

    it('guild', async () => {
        const guild = await make(answering(fixture('response_guild_with_members.xml'))).guild.query({ id: 1 });
        expect(typeof guild?.id).toBe('number');
    });

    it('forum', async () => {
        const forum = await make(answering(fixture('response_forum_19_page1.xml'))).forum.query({ id: 19 });
        expect(forum?.id).toBe(19);
    });

    it('thread', async () => {
        const thread = await make(answering(fixture('response_thread_1082079.xml'))).thread.query({ id: 1082079 });
        expect(thread?.id).toBe(1082079);
    });

    it('forumlist', async () => {
        const list = await make(answering(fixture('response_forumlist_227002_thing.xml'))).forumlist.query({ id: 227002, type: 'thing' });
        expect(list?.id).toBe(227002);
    });
});

describe('single-entity not found is undefined', () => {
    it('user (HTTP 404)', async () => {
        await expect(make(answering(notFound('user'), 404)).user.query({ name: 'bggtsclientnosuchuserzq9' })).resolves.toBeUndefined();
    });

    it('user with an empty id (the older BGG reply)', async () => {
        // Hand-written: BGG answered an unknown name this way before it moved to 404.
        const body = xml('<user id="" name="nobody" termsofuse="https://boardgamegeek.com/xmlapi/termsofuse"></user>');
        await expect(make(answering(body)).user.query({ name: 'nobody' })).resolves.toBeUndefined();
    });

    it('guild (root <error>)', async () => {
        await expect(make(answering(notFound('guild'))).guild.query({ id: 999999999 })).resolves.toBeUndefined();
    });

    it('thread (root <error>)', async () => {
        await expect(make(answering(notFound('thread'))).thread.query({ id: 999999999 })).resolves.toBeUndefined();
    });

    it('a 404 on another endpoint is still an error', async () => {
        const err = await rejectionOf<BggClientError>(make(answering(notFound('user'), 404)).guild.query({ id: 1 }));
        expect(err.kind).toBe('http');
    });

    it('forum: BGG serves its HTML home page, which stays a non-xml error', async () => {
        const err = await rejectionOf<BggClientError>(make(answering(notFound('forum'))).forum.query({ id: 999999999 }));
        expect(err.kind).toBe('non-xml');
    });

    it('forumlist: BGG answers any id with its default forums, so there is no not-found to detect', async () => {
        const list = await make(answering(notFound('forumlist'))).forumlist.query({ id: 999999999, type: 'thing' });
        expect(list?.id).toBe(999999999);
        expect(list?.forums.every((f) => f.numthreads === 0)).toBe(true);
    });
});

describe('response types', () => {
    it('follow the request id form', async () => {
        const c = make(answering(thingItems(1)));
        const t: BggThingDto | undefined = await c.thing.query({ id: 1 });
        const ts: BggThingDto[] = await c.thing.query({ id: [1] });
        const f: BggFamilyDto | undefined = await make(answering(notFound('thing'))).family.query({ id: 1 });
        const u: BggUserDto | undefined = await make(answering(notFound('user'), 404)).user.query({ name: 'x' });
        expect([t?.id, ts.length, f, u]).toEqual([1, 1, undefined, undefined]);
    });
});
