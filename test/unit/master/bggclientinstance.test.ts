import { BggClient } from '../../../src/master';
import { RetryingFetcher, TextFetcher, ThrottlingFetcher } from '../../../src/fetcher';
import { BggValidationError } from '../../../src/errors';
import { mockFetch } from '../utils/fetchMock';

/** Jest's node environment has no global fetch, so every client gets one. */
const fetch = mockFetch();

describe('BggClient', () => {
    it('should be composed by all clients', async () => {

        const instance = BggClient.Create({ fetch, apiKey: 'DUMMY_KEY' });

        const clients = ['thing', 'family', 'forumlist', 'forum', 'thread', 'user', 'guild', 'plays', 'play', 'collection', 'search', 'hot'];

        for (const [key] of Object.entries(instance)) {
            expect(clients.includes(key)).toBe(true);
        }
    });

    describe('Create() apiKey validation', () => {
        it('does not throw when apiKey is missing: a per-call key may supply it', () => {
            expect(() => BggClient.Create({ fetch })).not.toThrow();
        });

        it.each([
            ['an empty string', ''],
            ['whitespace only', '   '],
            ['not a string', 123 as unknown as string],
        ])('throws BggValidationError when apiKey is %s', (_label, apiKey) => {
            expect(() => BggClient.Create({ fetch, apiKey })).toThrow(BggValidationError);
            expect(() => BggClient.Create({ fetch, apiKey })).toThrow(/apiKey/);
        });

        it('treats undefined options as no options (and so needs a global fetch)', () => {
            expect(() => BggClient.Create(undefined)).toThrow(/No global fetch/);
        });
    });
});

describe('BggClient — retry wiring', () => {
  it('wraps the TextFetcher in a RetryingFetcher by default', () => {
    const client = BggClient.Create({ fetch, apiKey: 'TEST_KEY' });
    // Reach into one of the resource clients to inspect its fetcher:
    const fetcher = (client.thing as any).fetcher;
    expect(fetcher).toBeInstanceOf(RetryingFetcher);
  });

  it('composes RetryingFetcher(ThrottlingFetcher(TextFetcher)), or drops the throttle with throttle: false', () => {
    const throttled = (BggClient.Create({ fetch, apiKey: 'TEST_KEY', throttle: { minIntervalMs: 10 } }).thing as any).fetcher;
    expect(throttled.inner).toBeInstanceOf(ThrottlingFetcher);
    expect(throttled.inner.inner).toBeInstanceOf(TextFetcher);

    const direct = (BggClient.Create({ fetch, apiKey: 'TEST_KEY', throttle: false }).thing as any).fetcher;
    expect(direct.inner).toBeInstanceOf(TextFetcher);
  });

  it('accepts a retry option override without throwing', () => {
    expect(() =>
      BggClient.Create({
        fetch,
        apiKey: 'TEST_KEY',
        retry: { rateLimited: { maxAttempts: 1 } },
      }),
    ).not.toThrow();
  });
});
