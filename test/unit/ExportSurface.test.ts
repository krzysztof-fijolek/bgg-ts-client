import * as main from '../../src/index';
import * as browser from '../../src/index.browser';

/**
 * package.json's `exports` map forbids deep imports into dist, so anything a
 * consumer needs must be reachable from the root entry. These tests fail loudly
 * if a public symbol is added to a sub-barrel but never surfaced.
 */
describe('public export surface', () => {
    const runtimeExports = [
        'BGG_API_BASE_URL',
        'BggAbortError',
        'BggApiError',
        'BggAuthError',
        'BggBlockedError',
        'BggClient',
        'BggClientError',
        'BggNetworkError',
        'BggParseError',
        'BggQueuedError',
        'BggRateLimitError',
        'BggRequestTimeoutError',
        'BggTimeoutError',
        'BggValidationError',
        'IntervalLimiter',
        'MemoryCache',
        'VERSION',
        'default',
    ];

    const absent = ['DEFAULT_RETRY_OPTIONS', 'IFetcher', 'ResolvedRetryOptions', 'PaginationRequestDto', 'IRequest', 'Range', 'IBggThingClient'];

    it('exports exactly the contract value set', () => {
        expect(Object.keys(main).sort()).toEqual([...runtimeExports].sort());
    });

    it('browser entry exports exactly the same names', () => {
        expect(Object.keys(browser).sort()).toEqual(Object.keys(main).sort());
    });

    it.each(absent)('does not export %s', (name) => {
        expect(name in main).toBe(false);
        expect(name in browser).toBe(false);
    });

    it('keeps BggTimeoutError as the same class as BggQueuedError', () => {
        expect(main.BggTimeoutError).toBe(main.BggQueuedError);
    });

    it('exposes Create on BggClient and no CreateNew', () => {
        expect(typeof main.BggClient.Create).toBe('function');
        expect('CreateNew' in main.BggClient).toBe(false);
    });

    /**
     * The default export used to exist only on the browser entry, so the same
     * source built for Node ESM failed to link. It is condition-independent now.
     */
    it('carries a default export equal to BggClient', () => {
        expect(main.default).toBe(main.BggClient);
    });
});

describe('browser entry', () => {
    it('re-exports every runtime symbol the main entry has', () => {
        const missing = Object.keys(main).filter((name) => !(name in browser));

        expect(missing).toEqual([]);
    });

    it('defaults to BggClient', () => {
        expect(browser.default).toBe(main.BggClient);
    });
});

/**
 * Compile-time surface check: these type-only imports fail the build if the
 * root barrel stops exporting them. Values are never constructed.
 */
describe('type surface', () => {
    it('exposes option, request and DTO types from the root', () => {
        const options: main.BggClientOptions = { apiKey: 'KEY', baseUrl: 'https://proxy.example.com' };
        const retry: main.RetryOptions = { rateLimited: { maxAttempts: 1 } };
        const thing: main.IThingRequest = { id: 174430, stats: 1 };
        const collection: main.ICollectionRequest = { username: 'someone', subtype: 'boardgame' };
        const hot: main.IHotItemsRequest = { type: 'boardgame' };
        const query: main.QueryOptions = { limit: 10 };
        const flag: main.ParameterOneOrZero = 1;

        expect([options, retry, thing, collection, hot, query, flag].every(Boolean)).toBe(true);
    });
});
