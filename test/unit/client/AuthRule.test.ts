import { BggClient } from '../../../src/master';
import { BggAuthError, BggClientError } from '../../../src/errors';
import { isBggHost } from '../../../src/constants';
import type { BggClientOptions } from '../../../src/client/dto/BggClientOptions';
import { mockFetch, rejectionOf, sentHeaderNames, sentHeaders } from '../utils/fetchMock';

/** Builds a client with no timeout and no network retries (Create is still a singleton: use CreateNew). */
const build = (options: BggClientOptions) =>
    BggClient.CreateNew({ timeoutMs: 0, retry: { networkError: { maxAttempts: 0 } }, ...options });

describe('isBggHost', () => {
    it.each([
        'https://boardgamegeek.com/xmlapi2',
        'https://www.boardgamegeek.com/xmlapi2',
        'https://BoardGameGeek.com/xmlapi2',
        'https://boardgamegeek.com./xmlapi2',
        'https://rpggeek.com/xmlapi2',
        'https://www.rpggeek.com/xmlapi2',
        'https://videogamegeek.com/xmlapi2',
        'https://geekdo.com/xmlapi2',
        'https://api.geekdo.com/xmlapi2',
        'http://boardgamegeek.com:8080/xmlapi2',
    ])('treats %s as a BGG host', (url) => {
        expect(isBggHost(url)).toBe(true);
    });

    it.each([
        'https://proxy.example.com/bgg',
        'https://notboardgamegeek.com/xmlapi2',
        'https://boardgamegeek.com.evil.example/xmlapi2',
        'https://example.com/boardgamegeek.com',
        'http://localhost:3000/bgg',
        'not a url',
    ])('does not treat %s as a BGG host', (url) => {
        expect(isBggHost(url)).toBe(false);
    });
});

describe('missing token never reaches fetch', () => {
    it.each([
        ['the default baseUrl', undefined],
        ['www.boardgamegeek.com', 'https://www.boardgamegeek.com/xmlapi2'],
        ['api.geekdo.com', 'https://api.geekdo.com/xmlapi2'],
    ])('rejects with kind auth / missing-token for %s', async (_label, baseUrl) => {
        const fetch = mockFetch();
        const client = build({ fetch, baseUrl });

        const err = await rejectionOf<BggClientError>(client.hot.query({ type: 'boardgame' }));

        expect(err).toBeInstanceOf(BggClientError);
        expect(err.kind).toBe('auth');
        expect(err.endpoint).toBe('hot');
        expect(err.cause).toBeInstanceOf(BggAuthError);
        expect((err.cause as BggAuthError).reason).toBe('missing-token');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('applies to paginated endpoints too', async () => {
        const fetch = mockFetch();
        const client = build({ fetch });

        const err = await rejectionOf<BggClientError>(client.thing.query({ id: 174430 }));

        expect(err.kind).toBe('auth');
        expect(err.endpoint).toBe('thing');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('is satisfied by a per-call apiKey', async () => {
        const fetch = mockFetch();
        const client = build({ fetch });

        await client.hot.query({ type: 'boardgame' }, { apiKey: 'u1' });

        expect(fetch).toHaveBeenCalledTimes(1);
        expect(sentHeaders(fetch).Authorization).toBe('Bearer u1');
    });

    it('treats a blank per-call apiKey as absent', async () => {
        const fetch = mockFetch();
        const client = build({ fetch });

        const err = await rejectionOf<BggClientError>(client.hot.query({ type: 'boardgame' }, { apiKey: '   ' }));

        expect(err.kind).toBe('auth');
        expect(fetch).not.toHaveBeenCalled();
    });
});

describe('proxy without key sends no Authorization', () => {
    const baseUrl = 'https://proxy.example.com/bgg';

    it('calls fetch with no Authorization header when no key resolves', async () => {
        const fetch = mockFetch();
        const client = build({ fetch, baseUrl });

        await client.hot.query({ type: 'boardgame' });

        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][0]).toBe('https://proxy.example.com/bgg/hot?type=boardgame');
        expect(sentHeaderNames(fetch)).not.toContain('authorization');
    });

    it('sends Authorization: Bearer <key> when a key is configured', async () => {
        const fetch = mockFetch();
        const client = build({ fetch, baseUrl, apiKey: 'k' });

        await client.hot.query({ type: 'boardgame' });

        expect(sentHeaders(fetch).Authorization).toBe('Bearer k');
    });
});
