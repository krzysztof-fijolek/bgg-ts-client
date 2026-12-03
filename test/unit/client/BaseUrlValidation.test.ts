import { BGG_API_BASE_URL, normalizeBaseUrl } from '../../../src/constants';
import { BggClient } from '../../../src/master';
import { BggValidationError } from '../../../src/errors';
import { mockFetch } from '../utils/fetchMock';

/** Jest's node environment has no global fetch, so every client gets one. */
const fetch = mockFetch();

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

    it.each([
        ['a query string', 'https://h/bgg?x=1'],
        ['a bare query marker', 'https://h/bgg?'],
        ['a fragment', 'https://h/bgg#a'],
        ['a username', 'https://someuser@h/bgg'],
        ['userinfo', 'https://u:p@h/bgg'],
    ])('rejects %s', (_label, value) => {
        expect(() => normalizeBaseUrl(value)).toThrow(/baseUrl/);
    });

    it('never echoes userinfo in the rejection message', () => {
        let message = '';
        try {
            normalizeBaseUrl('https://hunter:s3cr3tpw@h/bgg');
        } catch (e) {
            message = (e as Error).message;
        }
        expect(message).toMatch(/baseUrl/);
        expect(message).not.toContain('s3cr3tpw');
        expect(message).not.toContain('hunter');
    });

    it('never echoes userinfo when the scheme is missing either', () => {
        let message = '';
        try {
            normalizeBaseUrl('hunter:s3cr3tpw@h/bgg');
        } catch (e) {
            message = (e as Error).message;
        }
        expect(message).toMatch(/baseUrl/);
        expect(message).not.toContain('s3cr3tpw');
        expect(message).not.toContain('hunter');
    });

    it('is idempotent', () => {
        const once = normalizeBaseUrl('https://proxy.example.com/bgg/');
        expect(normalizeBaseUrl(once)).toBe(once);
    });
});

describe('BggClient rejects a malformed baseUrl at construction', () => {
    it('throws from Create rather than on the first request', () => {
        expect(() => BggClient.Create({ fetch, apiKey: 'KEY', baseUrl: 'localhost:3000/bgg' }))
            .toThrow(/baseUrl must be an absolute http\(s\) URL/);
    });

    it('throws a BggValidationError for the client', () => {
        expect(() => BggClient.Create({ fetch, apiKey: 'KEY', baseUrl: 'https://u:s3cr3tpw@h/bgg' }))
            .toThrow(BggValidationError);
        expect(() => BggClient.Create({ fetch, apiKey: 'KEY', baseUrl: 'https://u:s3cr3tpw@h/bgg' }))
            .not.toThrow(/s3cr3tpw/);
    });
});

describe('BggClient warns about an unencrypted baseUrl', () => {
    let warn: jest.SpyInstance;
    beforeEach(() => { warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined); });
    afterEach(() => warn.mockRestore());

    it('warns once, mentioning the token, for plain http to a remote host', () => {
        BggClient.Create({ fetch, apiKey: 'KEY', baseUrl: 'http://example.com/x' });
        expect(warn).toHaveBeenCalledTimes(1);
        expect(String(warn.mock.calls[0][0])).toMatch(/unencrypted/);
    });

    it('does not warn when the client sends no credentials', () => {
        BggClient.Create({ fetch, baseUrl: 'http://bgg-proxy.internal:8080' });
        expect(warn).not.toHaveBeenCalled();
    });

    it('warns for a cookie-only client too', () => {
        BggClient.Create({ fetch, cookie: 'a=b', baseUrl: 'http://cookie-proxy.example.com' });
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('warns once per baseUrl, however many clients are created', () => {
        for (let i = 0; i < 5; i++) BggClient.Create({ fetch, apiKey: 'KEY', baseUrl: 'http://repeat.example.com/bgg' });
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it.each(['http://localhost:8080', 'http://127.0.0.1:8080', 'http://[::1]:8080', 'https://example.com/x'])(
        'does not warn for %s', (baseUrl) => {
            BggClient.Create({ fetch, apiKey: 'KEY', baseUrl });
            expect(warn).not.toHaveBeenCalled();
        });
});
