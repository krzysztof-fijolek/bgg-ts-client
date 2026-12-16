import { BggThingClient } from '../../../src/client';
import { BggThingDtoParser } from '../../../src/dto';
import { BggApiError, BggClientError } from '../../../src/errors';
import { IFetcher } from '../../../src/fetcher';
import { RequestPaginator } from '../../../src/paginator';
import { GenericQueryBuilder } from '../../../src/query';
import { IThingRequest } from '../../../src/request';
import { XmlResponseParser } from '../../../src/responseparser';

/**
 * query() has always funnelled failures into BggClientError, but
 * queryWithProgress() bypassed the wrapper, so the handler the README documents
 * (`if (!(error instanceof BggClientError)) throw error`) rethrew anything that
 * escaped this path. Both entry points now share one error contract.
 */
const clientThatFailsWith = (error: unknown) => {
    const fetcher: IFetcher<string, string> = {
        baseUrl: 'https://proxy.example.com/bgg',
        doFetch: () => Promise.reject(error),
    };
    return new BggThingClient(
        new GenericQueryBuilder<IThingRequest>(),
        fetcher,
        new XmlResponseParser(),
        new BggThingDtoParser(),
        new RequestPaginator()
    );
};

describe('queryWithProgress error contract', () => {
    it('wraps an unexpected error in BggClientError', async () => {
        const client = clientThatFailsWith(new TypeError('socket hang up'));

        await expect(client.queryWithProgress({ id: [1, 2, 3] }, { limit: 2 }))
            .rejects.toBeInstanceOf(BggClientError);
    });

    it('names the endpoint on the wrapped error', async () => {
        const client = clientThatFailsWith(new TypeError('socket hang up'));

        await expect(client.queryWithProgress({ id: [1, 2, 3] }, { limit: 2 }))
            .rejects.toThrow(/thing/);
    });

    it('keeps the typed API error reachable on cause, as query() does', async () => {
        const original = new BggApiError(500, 'https://proxy.example.com/bgg/thing?id=1');
        const client = clientThatFailsWith(original);

        const thrown = await client
            .queryWithProgress({ id: [1, 2, 3] }, { limit: 2 })
            .then(() => undefined, (error: unknown) => error);

        expect(thrown).toBeInstanceOf(BggClientError);
        expect((thrown as BggClientError).cause).toBe(original);
    });

    it('does not wrap an error that is already a BggClientError', async () => {
        const original = new BggClientError('thing');
        const client = clientThatFailsWith(original);

        await expect(client.queryWithProgress({ id: [1, 2, 3] }, { limit: 2 }))
            .rejects.toBe(original);
    });

    it('matches the contract query() already had', async () => {
        const client = clientThatFailsWith(new TypeError('socket hang up'));

        await expect(client.query({ id: [1, 2, 3] })).rejects.toBeInstanceOf(BggClientError);
    });
});

describe('queryWithProgress with an async onProgress', () => {
    const thingXml = (ids: number[]) =>
        `<items>${ids.map((id) => `<item type="boardgame" id="${id}"><name type="primary" value="g${id}"/></item>`).join('')}</items>`;
    const okClient = () => {
        const doFetch = jest.fn((url: string) => {
            const ids = /id=([\d,]+)/.exec(url)![1].split(',').map(Number);
            return Promise.resolve(thingXml(ids));
        });
        const fetcher: IFetcher<string, string> = { baseUrl: 'https://proxy.example.com/bgg', doFetch };
        const client = new BggThingClient(
            new GenericQueryBuilder<IThingRequest>(), fetcher, new XmlResponseParser(), new BggThingDtoParser(), new RequestPaginator()
        );
        return { client, doFetch };
    };

    it('a rejecting async handler rejects the call unwrapped and stops paging', async () => {
        const { client, doFetch } = okClient();
        const failure = new Error('db write failed');
        const thrown = await client
            .queryWithProgress({ id: [1, 2, 3] }, { limit: 1 }, async () => {
                await Promise.resolve();
                throw failure;
            })
            .then(() => undefined, (error: unknown) => error);

        expect(thrown).toBe(failure);
        expect(doFetch).toHaveBeenCalledTimes(1);
    });

    it('waits for an async handler before fetching the next page', async () => {
        const { client, doFetch } = okClient();
        const seen: string[] = [];
        await client.queryWithProgress({ id: [1, 2] }, { limit: 1 }, async ({ current }) => {
            seen.push(`start ${current} after ${doFetch.mock.calls.length} fetches`);
            await new Promise((r) => setTimeout(r, 5));
            seen.push(`end ${current}`);
        });
        expect(seen).toEqual(['start 1 after 1 fetches', 'end 1', 'start 2 after 2 fetches', 'end 2']);
    });
});
