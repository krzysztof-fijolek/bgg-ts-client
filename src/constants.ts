export const BGG_API_BASE_URL = 'https://boardgamegeek.com/xmlapi2';

/**
 * Resolves a user-supplied base URL to the form endpoints are appended to.
 * Blank/whitespace input falls back to the default host; trailing slashes are
 * dropped so `${base}/${endpoint}` never yields a doubled separator.
 */
export function normalizeBaseUrl(baseUrl?: string): string {
    const trimmed = baseUrl?.trim();
    if (!trimmed) return BGG_API_BASE_URL;
    return trimmed.replace(/\/+$/, '');
}

export const RETRY_DELAY_MS = 6000;
export const MAX_RETRY_ATTEMPTS = 5;

export const THING_QUERY_LIMIT = 50;
export const FAMILY_QUERY_LIMIT = 1;
export const FORUMLIST_QUERY_LIMIT = 50;
export const DEFAULT_PAGINATOR_LIMIT = 30;
