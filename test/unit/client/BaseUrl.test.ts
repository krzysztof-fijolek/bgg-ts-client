import fs from 'fs';
import path from 'path';
import { BggSearchClient } from '../../../src/client';
import { BggSearchDtoParser } from '../../../src/dto';
import { BGG_API_BASE_URL } from '../../../src/constants';
import { IFetcher } from '../../../src/fetcher';
import { GenericQueryBuilder } from '../../../src/query';
import { ISearchRequest } from '../../../src/request';
import { XmlResponseParser } from '../../../src/responseparser';

const searchXml = fs.readFileSync(
    path.join(__dirname, '..', '__fixtures__/response_search_gloom.xml'),
    'utf-8'
);

/** Records the absolute URL handed to doFetch. */
const stubFetcher = (baseUrl?: string) => {
    const calls: string[] = [];
    const fetcher: IFetcher<string, string> = {
        baseUrl,
        doFetch: (query: string) => {
            calls.push(query);
            return Promise.resolve(searchXml);
        },
    };
    return { fetcher, calls };
};

const searchClientWith = (fetcher: IFetcher<string, string>) =>
    new BggSearchClient(
        new GenericQueryBuilder<ISearchRequest>(),
        fetcher,
        new XmlResponseParser(),
        new BggSearchDtoParser()
    );

describe('baseUrl', () => {
    it('sends requests to the overridden host', async () => {
        const { fetcher, calls } = stubFetcher('https://proxy.example.com/bgg');

        await searchClientWith(fetcher).query({ query: 'gloom' });

        expect(calls[0]).toBe('https://proxy.example.com/bgg/search?query=gloom');
    });

    it('falls back to the BGG host when the fetcher exposes no baseUrl', async () => {
        const { fetcher, calls } = stubFetcher(undefined);

        await searchClientWith(fetcher).query({ query: 'gloom' });

        expect(calls[0]).toBe(`${BGG_API_BASE_URL}/search?query=gloom`);
    });

    it('exposes the endpoint on the resource property', () => {
        const { fetcher } = stubFetcher('https://proxy.example.com/bgg');

        expect(searchClientWith(fetcher).resource).toBe('https://proxy.example.com/bgg/search');
    });
});
