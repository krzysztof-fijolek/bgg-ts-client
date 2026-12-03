import { XMLParser } from 'fast-xml-parser';
import { BggClient } from '../../../src/master';
import { MemoryCache } from '../../../src/cache';
import { BggApiError, BggClientError, BggParseError } from '../../../src/errors';
import type { BggClientOptions } from '../../../src/client/dto/BggClientOptions';
import { mockFetch, rejectionOf, response } from '../utils/fetchMock';

const TOKEN = 'tok-secret-123456';
const COOKIE_VALUE = 'abcdef123456';
const COOKIE = `SessionID=${COOKIE_VALUE}`;

const build = (body: string, options: BggClientOptions = {}) => {
    const fetch = mockFetch(() => Promise.resolve(response({ body })));
    const client = BggClient.Create({ apiKey: TOKEN, timeoutMs: 0, throttle: false, fetch, ...options });
    return { client, fetch };
};

/** Every string an error exposes, down its cause chain, including bodyPreview. */
function exposedText(err: unknown): string {
    const parts: string[] = [];
    let current: unknown = err;
    for (let depth = 0; current !== undefined && current !== null && depth < 6; depth++) {
        parts.push(String(current));
        if (current instanceof Error) parts.push(current.message, current.stack ?? '');
        const preview = (current as { bodyPreview?: unknown }).bodyPreview;
        if (typeof preview === 'string') parts.push(preview);
        current = (current as { cause?: unknown }).cause;
    }
    return parts.join('\n');
}

describe('secrets are masked in errors built from a 2xx body', () => {
    const echo = `Authorization: Bearer ${TOKEN}\nCookie: ${COOKIE}`;
    const bodies: Array<[string, string, string]> = [
        ['a 200 HTML echo', `<!DOCTYPE html><html><body><pre>${echo}</pre></body></html>`, 'non-xml'],
        ['a 200 text echo', `{"headers":{"authorization":"Bearer ${TOKEN}","cookie":"${COOKIE}"}}`, 'non-xml'],
        ['a 200 malformed XML echo', `<?xml version="1.0"?><items><echo>${echo}</echo><!-- unclosed`, 'parse'],
        ['a 200 <errors> echo', `<errors><error><message>Invalid token ${TOKEN} for ${COOKIE}</message></error></errors>`, 'bgg-error'],
        ['a 200 root <error> echo', `<?xml version="1.0"?><error message="Bad token ${TOKEN} / ${COOKIE_VALUE}"/>`, 'bgg-error'],
        ['a 200 wrong-root echo', `<?xml version="1.0"?><request><auth>${TOKEN}</auth><cookie>${COOKIE}</cookie></request>`, 'parse'],
    ];

    it.each(bodies)('%s (client credentials)', async (_label, body, kind) => {
        const { client } = build(body, { cookie: COOKIE });
        const err = await rejectionOf<BggClientError>(client.hot.query({ type: 'boardgame' }));

        expect(err.kind).toBe(kind);
        const text = exposedText(err);
        expect(text).not.toContain(TOKEN);
        expect(text).not.toContain(COOKIE_VALUE);
        expect(text).toContain('***');
    });

    it.each(bodies)('%s (per-call credentials)', async (_label, body, kind) => {
        const { client } = build(body, { apiKey: undefined, baseUrl: 'https://proxy.example.com/bgg' });
        const err = await rejectionOf<BggClientError>(
            client.hot.query({ type: 'boardgame' }, { apiKey: TOKEN, cookie: COOKIE }),
        );

        expect(err.kind).toBe(kind);
        const text = exposedText(err);
        expect(text).not.toContain(TOKEN);
        expect(text).not.toContain(COOKIE_VALUE);
    });
});

describe('a 200 body with an unexpected root element rejects', () => {
    it.each([
        ['plays', `<?xml version="1.0" encoding="utf-8"?><error message='Rate limit exceeded.' />`],
        ['collection', `<?xml version="1.0" encoding="utf-8"?><error message='Rate limit exceeded.' />`],
        ['search', `<error message="Rate limit exceeded."/>`],
        ['thing', `<error message="Rate limit exceeded."/>`],
        ['hot', `<error message="Rate limit exceeded."/>`],
    ])('%s: a root <error> is kind bgg-error with its message', async (endpoint, body) => {
        const { client } = build(body);
        const call = {
            plays: () => client.plays.query({ username: 'nobody' }),
            collection: () => client.collection.query({ username: 'nobody' }),
            search: () => client.search.query({ query: 'x' }),
            thing: () => client.thing.query({ id: 1 }),
            hot: () => client.hot.query({ type: 'boardgame' }),
        }[endpoint]!;
        const err = await rejectionOf<BggClientError>(call());

        expect(err.kind).toBe('bgg-error');
        expect(err.cause).toBeInstanceOf(BggApiError);
        expect(err.cause!.message).toBe('Rate limit exceeded.');
    });

    it("BGG's <div class='messagebox error'> reply is kind bgg-error with its text", async () => {
        const { client } = build(`<?xml version="1.0" encoding="utf-8"?><div class='messagebox error'>\n\tInvalid object or user\n</div>`);
        const err = await rejectionOf<BggClientError>(client.plays.query({ username: 'nobody' }));

        expect(err.kind).toBe('bgg-error');
        expect(err.cause!.message).toBe('Invalid object or user');
    });

    it.each([
        ['an S3-style <Error>', '<?xml version="1.0"?><Error><Code>AccessDenied</Code><Message>Access Denied</Message></Error>'],
        ['a <message> document', '<message>Your request for this collection has been accepted and will be processed.</message>'],
        ["another endpoint's root", '<?xml version="1.0"?><plays username="x" total="0" page="1"></plays>'],
    ])('%s is kind parse (malformed)', async (_label, body) => {
        const { client } = build(body);
        for (const call of [
            () => client.thing.query({ id: [1, 2] }),
            () => client.collection.query({ username: 'x' }),
            () => client.guild.query({ id: 1 }),
        ]) {
            const err = await rejectionOf<BggClientError>(call());
            expect(err.kind).toBe('parse');
            expect(err.cause).toBeInstanceOf(BggParseError);
            expect((err.cause as BggParseError).reason).toBe('malformed');
            expect(err.cause!.message).toMatch(/root element/);
        }
    });

    it('thread and guild: a root <error> still means not found', async () => {
        const thread = build(`<?xml version="1.0" encoding="utf-8"?><error message='Thread Not Found' />`).client;
        const guild = build(`<?xml version="1.0" encoding="utf-8"?><error message='Not Found' />`).client;

        await expect(thread.thread.query({ id: 1 })).resolves.toBeUndefined();
        await expect(guild.guild.query({ id: 1 })).resolves.toBeUndefined();
    });

    it.each([
        ['thing', 'items', () => (c: BggClient) => c.thing.query({ id: 1 })],
        ['plays', 'plays', () => (c: BggClient) => c.plays.query({ username: 'x' })],
        ['forumlist', 'forums', () => (c: BggClient) => c.forumlist.query({ id: 1, type: 'thing' })],
        ['forum', 'forum', () => (c: BggClient) => c.forum.query({ id: 1 })],
        ['user', 'user', () => (c: BggClient) => c.user.query({ name: 'x' })],
    ])('%s: its own root <%s> is accepted, with a comment and a doctype before it', async (_e, root, call) => {
        const { client } = build(`<?xml version="1.0"?>\n<!-- generated -->\n<!DOCTYPE ${root}>\n<${root} termsofuse="x"></${root}>`);
        await expect(call()(client).then(() => 'resolved')).resolves.toBe('resolved');
    });
});

describe('the cache stores only bodies the response parser accepted', () => {
    const cached = (body: string, run: (c: BggClient) => Promise<unknown>) => async () => {
        const adapter = new MemoryCache();
        const setItem = jest.spyOn(adapter, 'setItem');
        const { client, fetch } = build(body, { cache: { adapter } });
        await run(client).catch(() => undefined);
        await run(client).catch(() => undefined);
        return { setItem, fetch };
    };

    it.each([
        ['an <errors> body behind a comment', '<?xml version="1.0"?>\n<!-- x -->\n<errors><error><message>Invalid username specified</message></error></errors>'],
        ['a wrong-root body', "<?xml version=\"1.0\"?><div class='messagebox error'>Invalid object or user</div>"],
        ['a <message> body', '<message>Your request has been accepted.</message>'],
        ['a root <error> behind a comment', '<?xml version="1.0"?><!-- x --><error message="Rate limit exceeded."/>'],
    ])('%s is never written', async (_label, body) => {
        const { setItem, fetch } = await cached(body, (c) => c.collection.query({ username: 'x' }))();
        expect(setItem).not.toHaveBeenCalled();
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('a not-found <error> (guild) behind a comment is never written', async () => {
        const { setItem, fetch } = await cached(
            '<?xml version="1.0"?><!-- x --><error message="Not Found"/>',
            (c) => c.guild.query({ id: 1 }),
        )();
        expect(setItem).not.toHaveBeenCalled();
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it.each([
        ['a newline before the XML declaration', '\n<?xml version="1.0" encoding="utf-8"?><items total="0" termsofuse="x"></items>'],
        ['an unescaped & in text', '<?xml version="1.0"?><items total="1" termsofuse="x"><item type="boardgame" id="1"><name type="primary" value="A"/><yearpublished value="2000"/></item><note>Tom & Jerry</note></items>'],
    ])('%s parses for the caller, so it is cached', async (_label, body) => {
        const { setItem, fetch } = await cached(body, (c) => c.search.query({ query: 'x' }))();
        expect(setItem).toHaveBeenCalledTimes(1);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('a cache miss parses the body once', async () => {
        const parse = jest.spyOn(XMLParser.prototype, 'parse');
        try {
            const adapter = new MemoryCache();
            const { client } = build('<?xml version="1.0"?><items total="0" termsofuse="x"></items>', { cache: { adapter } });
            await client.search.query({ query: 'x' });
            expect(parse).toHaveBeenCalledTimes(1);
        } finally {
            parse.mockRestore();
        }
    });

    it('a hit is not written again (its expiry stays)', async () => {
        const adapter = new MemoryCache();
        const setItem = jest.spyOn(adapter, 'setItem');
        const { client, fetch } = build('<?xml version="1.0"?><items total="0" termsofuse="x"></items>', { cache: { adapter } });
        await client.search.query({ query: 'x' });
        await client.search.query({ query: 'x' });
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(setItem).toHaveBeenCalledTimes(1);
    });
});
