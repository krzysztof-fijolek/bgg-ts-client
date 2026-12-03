import { BggValidationError } from "../errors";
import { MAX_TIMER_MS } from "../constants";

/** Endpoints whose `id` is required. */
const ID_ENDPOINTS = new Set(['thing', 'family', 'forumlist', 'forum', 'thread', 'guild']);

/** Endpoints that accept an id array (contract §1.7); every other `id` is one number. */
const ID_ARRAY_ENDPOINTS = new Set(['thing', 'family', 'collection']);

/** A safe integer: a larger one is sent as `1e+21`. */
const isPositiveInt = (value: unknown): boolean =>
    typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

/** A positive integer, or (where allowed) a non-empty array of them. */
const isValidId = (value: unknown, allowArray: boolean): boolean =>
    Array.isArray(value)
        ? allowArray && value.length > 0 && value.every(isPositiveInt)
        : isPositiveInt(value);

const isPresent = (value: unknown): boolean => value !== undefined && value !== null;

/** Whitespace-only counts as empty: BGG cannot answer it. */
const isNonEmptyString = (value: unknown): boolean => typeof value === 'string' && value.trim() !== '';

/**
 * True when `s` holds a UTF-16 surrogate without its pair: `encodeURIComponent`
 * throws on it. A loop, not a lookbehind regex, which older Safari cannot parse.
 */
function hasUnpairedSurrogate(s: string): boolean {
    for (let i = 0; i < s.length; i++) {
        const code = s.charCodeAt(i);
        if (code >= 0xd800 && code <= 0xdbff) {
            const next = s.charCodeAt(i + 1);
            if (next >= 0xdc00 && next <= 0xdfff) i++;
            else return true;
        } else if (code >= 0xdc00 && code <= 0xdfff) {
            return true;
        }
    }
    return false;
}

/**
 * Per-call options (RequestOptions, and the RequestOptions part of
 * ProgressOptions and IterateOptions). Checked before any request, so a bad
 * value is kind 'validation' rather than a TypeError deep in the transport
 * (kind 'unknown') or a silently disabled timeout.
 */
export function validateRequestOptions(endpoint: string, options: unknown): void {
    if (options === undefined || options === null) return;
    const fail = (message: string): never => { throw new BggValidationError(endpoint, message); };
    if (typeof options !== 'object' || Array.isArray(options)) fail('options must be an object');
    const { apiKey, cookie, signal, timeoutMs, cache } = options as Record<string, unknown>;
    if (apiKey !== undefined && typeof apiKey !== 'string') fail('apiKey must be a string');
    if (cookie !== undefined && typeof cookie !== 'string') fail('cookie must be a string');
    if (timeoutMs !== undefined && !(typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs >= 0 && timeoutMs <= MAX_TIMER_MS)) {
        fail(`timeoutMs must be a non-negative number up to ${MAX_TIMER_MS}`);
    }
    if (cache !== undefined && typeof cache !== 'boolean') fail('cache must be a boolean');
    if (signal !== undefined) {
        const s = signal as { aborted?: unknown; addEventListener?: unknown } | null;
        if (typeof s !== 'object' || s === null || typeof s.aborted !== 'boolean' || typeof s.addEventListener !== 'function') {
            fail('signal must be an AbortSignal');
        }
    }
}

/**
 * Structure-only request checks (contract §1.7): what BGG cannot answer
 * meaningfully at all. There are no enum-membership or range checks; BGG
 * decides those. Throws BggValidationError, so no request is sent.
 */
export function validateRequest(endpoint: string, request: Record<string, unknown>): void {
    const fail = (message: string): never => { throw new BggValidationError(endpoint, message); };
    if (typeof request !== 'object' || request === null || Array.isArray(request)) fail('request must be an object');
    const allowArray = ID_ARRAY_ENDPOINTS.has(endpoint);
    const checkId = (): void => {
        if (!isValidId(request.id, allowArray)) {
            fail(allowArray
                ? 'id must be a positive integer or a non-empty array of positive integers'
                : 'id must be a positive integer (this endpoint takes one id)');
        }
    };
    for (const [key, value] of Object.entries(request)) {
        const strings = Array.isArray(value) ? value : [value];
        if (strings.some((s) => typeof s === 'string' && hasUnpairedSurrogate(s))) {
            fail(`${key} contains an unpaired UTF-16 surrogate`);
        }
    }

    if (ID_ENDPOINTS.has(endpoint)) {
        if (!isPresent(request.id)) fail('id is required');
        checkId();
    } else if (endpoint === 'collection') {
        if (!isNonEmptyString(request.username)) fail('username must be a non-empty string');
        if (isPresent(request.id)) checkId();
    } else if (endpoint === 'plays') {
        if (isPresent(request.id)) checkId();
        else if (!isNonEmptyString(request.username)) fail('username or id is required');
    } else if (endpoint === 'user') {
        if (!isNonEmptyString(request.name)) fail('name must be a non-empty string');
    } else if (endpoint === 'search') {
        if (typeof request.query !== 'string' || request.query.trim() === '') fail('query must be a non-empty string');
    }
}
