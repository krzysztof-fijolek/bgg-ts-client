import { TextFetcher, RetryingFetcher, resolveRetryOptions } from '../../../src/fetcher';
import { BGG_API_BASE_URL, normalizeBaseUrl } from '../../../src/constants';

describe('normalizeBaseUrl', () => {
    it('defaults to the BGG host', () => {
        expect(normalizeBaseUrl(undefined)).toBe(BGG_API_BASE_URL);
    });

    it('treats blank input as absent', () => {
        expect(normalizeBaseUrl('')).toBe(BGG_API_BASE_URL);
        expect(normalizeBaseUrl('   ')).toBe(BGG_API_BASE_URL);
    });

    it('strips trailing slashes so endpoints join cleanly', () => {
        expect(normalizeBaseUrl('https://proxy.example.com/bgg/')).toBe('https://proxy.example.com/bgg');
        expect(normalizeBaseUrl('https://proxy.example.com/bgg///')).toBe('https://proxy.example.com/bgg');
    });

    it('trims surrounding whitespace', () => {
        expect(normalizeBaseUrl('  https://proxy.example.com  ')).toBe('https://proxy.example.com');
    });
});

describe('TextFetcher.baseUrl', () => {
    it('defaults to the BGG host', () => {
        expect(new TextFetcher({ apiKey: 'KEY' }).baseUrl).toBe(BGG_API_BASE_URL);
    });

    it('honors an override', () => {
        expect(new TextFetcher({ apiKey: 'KEY', baseUrl: 'https://proxy.example.com/bgg' }).baseUrl)
            .toBe('https://proxy.example.com/bgg');
    });

    it('normalizes an override with a trailing slash', () => {
        expect(new TextFetcher({ apiKey: 'KEY', baseUrl: 'https://proxy.example.com/bgg/' }).baseUrl)
            .toBe('https://proxy.example.com/bgg');
    });
});

describe('RetryingFetcher.baseUrl', () => {
    it('reflects the inner fetcher', () => {
        const inner = new TextFetcher({ apiKey: 'KEY', baseUrl: 'https://proxy.example.com/bgg' });
        const retrying = new RetryingFetcher(inner, resolveRetryOptions(undefined));

        expect(retrying.baseUrl).toBe('https://proxy.example.com/bgg');
    });

    it('falls back to the BGG host when the inner fetcher exposes none', () => {
        const inner = { doFetch: () => Promise.resolve('') };
        const retrying = new RetryingFetcher(inner, resolveRetryOptions(undefined));

        expect(retrying.baseUrl).toBe(BGG_API_BASE_URL);
    });
});
