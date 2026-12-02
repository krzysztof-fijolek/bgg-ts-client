import { BGG_API_BASE_URL, normalizeBaseUrl } from '../../../src/constants';
import { BggClient } from '../../../src/master';

/**
 * A malformed baseUrl used to survive construction and surface only on the first
 * request, after the networkError retry bucket had exhausted — several seconds
 * of backoff ending in an error that never mentioned baseUrl.
 */
describe('normalizeBaseUrl', () => {
    it('falls back to the BGG host for blank input', () => {
        expect(normalizeBaseUrl(undefined)).toBe(BGG_API_BASE_URL);
        expect(normalizeBaseUrl('')).toBe(BGG_API_BASE_URL);
        expect(normalizeBaseUrl('   ')).toBe(BGG_API_BASE_URL);
    });

    it('strips trailing slashes', () => {
        expect(normalizeBaseUrl('https://proxy.example.com/bgg/')).toBe('https://proxy.example.com/bgg');
        expect(normalizeBaseUrl('https://proxy.example.com/bgg///')).toBe('https://proxy.example.com/bgg');
    });

    it('accepts http as well as https', () => {
        expect(normalizeBaseUrl('http://localhost:3000/bgg')).toBe('http://localhost:3000/bgg');
    });

    it.each([
        ['no scheme', 'localhost:3000/bgg'],
        ['a typo in the scheme', 'httpz//typo'],
        ['a bare host', 'proxy.example.com'],
        ['a relative path', '/bgg'],
        ['a non-http scheme', 'ftp://proxy.example.com'],
        ['a file URL', 'file:///etc/passwd'],
    ])('rejects %s', (_label, value) => {
        expect(() => normalizeBaseUrl(value)).toThrow(/baseUrl must be an absolute http\(s\) URL/);
    });

    it('quotes the offending value so the message points at the typo', () => {
        expect(() => normalizeBaseUrl('localhost:3000/bgg')).toThrow(/"localhost:3000\/bgg"/);
    });

    it('is idempotent', () => {
        const once = normalizeBaseUrl('https://proxy.example.com/bgg/');
        expect(normalizeBaseUrl(once)).toBe(once);
    });
});

describe('BggClient rejects a malformed baseUrl at construction', () => {
    it('throws from CreateNew rather than on the first request', () => {
        expect(() => BggClient.CreateNew({ apiKey: 'KEY', baseUrl: 'localhost:3000/bgg' }))
            .toThrow(/baseUrl must be an absolute http\(s\) URL/);
    });
});
