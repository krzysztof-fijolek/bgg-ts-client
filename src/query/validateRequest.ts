import { BggValidationError } from "../errors";
import { MAX_TIMER_MS } from "../constants";

const ID_ENDPOINTS = new Set(['thing', 'family', 'forumlist', 'forum', 'thread', 'guild']);

const isPositiveInt = (value: unknown): boolean =>
    typeof value === 'number' && Number.isInteger(value) && value > 0;

/** A positive integer, or a non-empty array of them. */
const isValidId = (value: unknown): boolean =>
    Array.isArray(value) ? value.length > 0 && value.every(isPositiveInt) : isPositiveInt(value);

const isPresent = (value: unknown): boolean => value !== undefined && value !== null;

const isNonEmptyString = (value: unknown): boolean => typeof value === 'string' && value !== '';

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
    const checkId = (): void => {
        if (!isValidId(request.id)) fail('id must be a positive integer or a non-empty array of positive integers');
    };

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
