export const BGG_API_BASE_URL = 'https://boardgamegeek.com/xmlapi2';

/** Per-attempt request timeout when none is configured. */
export const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * The longest delay `setTimeout` honours (2^31 - 1 ms, about 24.8 days). A
 * longer one fires after 1 ms, so a timeout or back-off above it is refused
 * (options) or capped (a server's Retry-After).
 */
export const MAX_TIMER_MS = 2_147_483_647;

/** An HTTP header name: an RFC 7230 token. `fetch` throws on anything else, on every attempt. */
export function isValidHeaderName(name: string): boolean {
    return /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name);
}

/** Registrable domains whose hosts require an application token. */
const BGG_DOMAINS = ['boardgamegeek.com', 'rpggeek.com', 'videogamegeek.com', 'geekdo.com'];

/**
 * True when `baseUrl` points at BGG itself: its hostname is one of the BGG
 * domains or a subdomain of one (`www.boardgamegeek.com`, `api.geekdo.com`).
 * BGG answers no request without a Bearer token, so for these hosts a call
 * with no key is refused before it reaches the network. Anything else is a
 * proxy, which may add the token itself.
 */
export function isBggHost(baseUrl: string): boolean {
    let hostname: string;
    try {
        hostname = new URL(baseUrl).hostname.toLowerCase();
    } catch {
        return false;
    }
    // A fully qualified name ('boardgamegeek.com.') is the same host.
    hostname = hostname.replace(/\.$/, '');
    return BGG_DOMAINS.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

/**
 * The key a call uses: the per-call key, else the client key. A blank key
 * (empty or whitespace) at either level counts as absent.
 */
export function resolveApiKey(perCall: string | undefined, client: string | undefined): string | undefined {
    if (typeof perCall === 'string' && perCall.trim() !== '') return perCall;
    if (typeof client === 'string' && client.trim() !== '') return client;
    return undefined;
}

/**
 * True when `value` cannot be sent as an HTTP header value: it holds a control
 * character other than tab (CR, LF, NUL, …), DEL, or a character above U+00FF.
 * `fetch` rejects such a value with a message that quotes it, so credentials
 * are checked first and refused without echoing them.
 */
export function hasUnsafeHeaderChars(value: string): boolean {
    return /[^\t\x20-\x7E\x80-\xFF]/.test(value);
}

/** The validation message for a header-unsafe option. Names the option, never its value. */
export function unsafeHeaderValueMessage(option: string): string {
    return `${option} contains a character that is not allowed in an HTTP header ` +
        '(a line break, NUL or other control character, or a character above U+00FF). ' +
        'Check for a stray newline in the environment variable it came from';
}

/**
 * Resolves a user-supplied base URL to the form endpoints are appended to.
 * Blank/whitespace input falls back to the default host; trailing slashes are
 * dropped so `${base}/${endpoint}` never yields a doubled separator.
 *
 * Throws on anything that is not an absolute http(s) URL. Without this check a
 * typo ('localhost:3000/bgg') builds a client that fails only on the first
 * request, inside the networkError retry bucket — several seconds of backoff
 * ending in an error that never mentions baseUrl.
 *
 * Also rejects a query string, a fragment and userinfo (user:password@): the
 * endpoint path and query are appended to this value, so a query or fragment
 * would corrupt every request, and credentials belong in `apiKey`, not a URL.
 */
export function normalizeBaseUrl(baseUrl?: string): string {
    const trimmed = baseUrl?.trim();
    if (!trimmed) return BGG_API_BASE_URL;

    // One message for the shape errors: 'localhost:3000/bgg' parses as a URL with
    // the scheme 'localhost:', so a separate "bad protocol" error would report
    // that instead of the real mistake, which is the missing scheme. The quoted
    // value has userinfo redacted: messages end up in logs.
    const reject = (reason = 'must be an absolute http(s) URL') => {
        throw new Error(
            `BggClient: baseUrl ${reason}, received "${redactUserinfo(trimmed)}". ` +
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
    if (parsed.username || parsed.password) {
        return reject('must not contain credentials (user:password@)');
    }
    // A bare '?' or '#' leaves parsed.search/hash empty, so test the raw string.
    if (parsed.search || parsed.hash || /[?#]/.test(trimmed)) {
        return reject('must not contain a query string or fragment');
    }

    return trimmed.replace(/\/+$/, '');
}

/** Replaces anything that looks like userinfo in a string quoted in a message. */
function redactUserinfo(value: string): string {
    const scheme = /^[a-z][a-z0-9+.-]*:\/\//i.exec(value)?.[0] ?? '';
    const rest = value.slice(scheme.length);
    const authorityEnd = rest.search(/[/?#]/);
    const authority = authorityEnd === -1 ? rest : rest.slice(0, authorityEnd);
    const at = authority.lastIndexOf('@');
    return at === -1 ? value : `${scheme}***@${rest.slice(at + 1)}`;
}

/** Base URLs already warned about in this module copy: one warning per URL, not per Create(). */
const warnedInsecure = new Set<string>();

/**
 * Warns when a client-wide token or cookie would travel over plain http to a
 * non-loopback host. Silent for a client with no credentials (a proxy that
 * adds the token itself), and once per baseUrl, since `Create()` may run per
 * request. Call once per client construction, not from normalizeBaseUrl
 * (which runs several times per client).
 */
export function warnIfInsecureBaseUrl(normalizedBaseUrl: string, hasCredentials = true): void {
    if (!hasCredentials || warnedInsecure.has(normalizedBaseUrl)) return;
    const { protocol, hostname } = new URL(normalizedBaseUrl);
    if (protocol !== 'http:') return;
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') return;
    warnedInsecure.add(normalizedBaseUrl);
    console.warn(
        `BggClient: baseUrl "${normalizedBaseUrl}" uses plain http, so the API token travels unencrypted. ` +
        'Use https unless this is a local development proxy.'
    );
}


export const THING_QUERY_LIMIT = 20;
export const FAMILY_QUERY_LIMIT = 1;
export const DEFAULT_PAGINATOR_LIMIT = 30;
