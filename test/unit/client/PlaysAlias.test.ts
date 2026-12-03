import { BggClient } from '../../../src/master';
import { BggClientError } from '../../../src/errors';
import { mockFetch, rejectionOf } from '../utils/fetchMock';

const make = (fetch = mockFetch()) =>
    BggClient.Create({ fetch, apiKey: 'k', timeoutMs: 0, throttle: false, retry: { networkError: { maxAttempts: 0 } } });

describe('plays endpoint name', () => {
    it('client.play is the very same object as client.plays', () => {
        const client = make();
        expect(client.play).toBe(client.plays);
    });

    it('a plays error names the endpoint "plays"', async () => {
        const client = make(mockFetch(() => Promise.reject(new TypeError('socket'))));
        const err = await rejectionOf<BggClientError>(client.plays.query({ username: 'x' }));
        expect(err).toBeInstanceOf(BggClientError);
        expect(err.endpoint).toBe('plays');
    });
});
