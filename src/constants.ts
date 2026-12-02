export const BGG_API_BASE_URL = 'https://boardgamegeek.com/xmlapi2';

/**
 * Resolves a user-supplied base URL to the form endpoints are appended to.
 * Blank/whitespace input falls back to the default host; trailing slashes are
 * dropped so `${base}/${endpoint}` never yields a doubled separator.
 *
 * Throws on anything that is not an absolute http(s) URL. Without this check a
 * typo ('localhost:3000/bgg') builds a client that fails only on the first
 * request, inside the networkError retry bucket — several seconds of backoff
 * ending in an error that never mentions baseUrl.
 */
export function normalizeBaseUrl(baseUrl?: string): string {
    const trimmed = baseUrl?.trim();
    if (!trimmed) return BGG_API_BASE_URL;

    // One message for every rejection: 'localhost:3000/bgg' parses as a URL with
    // the scheme 'localhost:', so a separate "bad protocol" error would report
    // that instead of the real mistake, which is the missing scheme.
    const reject = () => {
        throw new Error(
            `BggClient: baseUrl must be an absolute http(s) URL, received "${trimmed}". ` +
            'Include the scheme, e.g. https://proxy.example.com/bgg'
        );
    };

    let parsed: URL;
    try {
        parsed = new URL(trimmed);
    } catch {
        return reject();
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return reject();
    }

    return trimmed.replace(/\/+$/, '');
}

export const RETRY_DELAY_MS = 6000;
export const MAX_RETRY_ATTEMPTS = 5;

export const THING_QUERY_LIMIT = 50;
export const FAMILY_QUERY_LIMIT = 1;
export const FORUMLIST_QUERY_LIMIT = 50;
export const DEFAULT_PAGINATOR_LIMIT = 30;
