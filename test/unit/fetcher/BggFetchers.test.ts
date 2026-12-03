import { TextFetcher } from "../../../src/fetcher";
import fs from 'fs';
import path from 'path';
import { mockFetch, response } from '../utils/fetchMock';

const thingXml = fs.readFileSync(path.join(__dirname, '..', '__fixtures__/response_thing_174430.xml'), 'utf-8');

describe('Bgg response fetcher', () => {
    test('should fetch thing endpoint and get text response', async () => {
        const query = 'https://boardgamegeek.com/xmlapi2/thing?id=174430';
        const fetch = mockFetch(() => Promise.resolve(response({ body: thingXml })));
        const fetcher = new TextFetcher({ apiKey: 'DUMMY_KEY', fetch });

        await expect(fetcher.doFetch(query, {})).resolves.toBe(thingXml);
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][0]).toBe(query);
    });
});
