import { BggValidationError } from "../errors";

const ID_ENDPOINTS = new Set(['thing', 'family', 'forumlist', 'forum', 'thread', 'guild']);

const isPositiveInt = (value: unknown): boolean =>
    typeof value === 'number' && Number.isInteger(value) && value > 0;

/** A positive integer, or a non-empty array of them. */
const isValidId = (value: unknown): boolean =>
    Array.isArray(value) ? value.length > 0 && value.every(isPositiveInt) : isPositiveInt(value);

const isPresent = (value: unknown): boolean => value !== undefined && value !== null;

const isNonEmptyString = (value: unknown): boolean => typeof value === 'string' && value !== '';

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
