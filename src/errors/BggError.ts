export type BggErrorKind =
  | 'auth'
  | 'blocked'
  | 'rate-limited'
  | 'queued-timeout'
  | 'server'
  | 'http'
  | 'bgg-error'
  | 'non-xml'
  | 'parse'
  | 'timeout'
  | 'network'
  | 'aborted'
  | 'validation'
  | 'unknown';

export type BggParseErrorReason = 'empty' | 'non-xml' | 'malformed';

/**
 * Cross-copy brand: each instance carries the chain of its class names under
 * this global symbol, so `instanceof` works across ESM/CJS copies and duplicate installs.
 */
const BRAND = Symbol.for('bgg-ts-client.error');

function brand(self: object, name: string): void {
  const target = self as Record<symbol, unknown>;
  const chain = Array.isArray(target[BRAND]) ? (target[BRAND] as string[]) : [];
  Object.defineProperty(self, BRAND, {
    value: [...chain, name],
    enumerable: false,
    writable: true,
    configurable: true,
  });
}

function hasBrand(value: unknown, name: string): boolean {
  const chain = (value as Record<symbol, unknown> | null | undefined)?.[BRAND];
  return Array.isArray(chain) && chain.includes(name);
}

/**
 * `instanceof` for a library class checks the cross-copy brand. A user subclass
 * (`class MyErr extends BggApiError {}`) inherits this static, so for it fall back
 * to the ordinary prototype check: `new BggApiError() instanceof MyErr` stays false.
 */
function isBranded(self: unknown, own: unknown, value: unknown, name: string): boolean {
  if (self !== own) return Function.prototype[Symbol.hasInstance].call(self as Function, value);
  return hasBrand(value, name);
}

const PREVIEW_MAX = 500;

export class BggApiError extends Error {
  readonly statusCode: number;
  readonly url: string;
  readonly bodyPreview?: string;

  static [Symbol.hasInstance](v: unknown): v is BggApiError {
    return isBranded(this, BggApiError, v, 'BggApiError');
  }

  constructor(statusCode: number, url: string, message?: string, bodyPreview?: string) {
    super(message || `BGG API request failed with status ${statusCode}: ${url}`);
    brand(this, 'BggApiError');
    this.name = 'BggApiError';
    this.statusCode = statusCode;
    this.url = url;
    this.bodyPreview = bodyPreview?.substring(0, PREVIEW_MAX);
  }
}

export class BggAuthError extends BggApiError {
  readonly reason: 'missing-token' | 'rejected';

  static [Symbol.hasInstance](v: unknown): v is BggAuthError {
    return isBranded(this, BggAuthError, v, 'BggAuthError');
  }

  constructor(url: string, reason: 'missing-token' | 'rejected') {
    super(
      401,
      url,
      reason === 'missing-token'
        ? 'BGG requires an application token: set the apiKey option (register an application at https://boardgamegeek.com/applications to obtain one)'
        : 'BGG rejected the application token (401): check that it is valid and approved at https://boardgamegeek.com/applications'
    );
    brand(this, 'BggAuthError');
    this.name = 'BggAuthError';
    this.reason = reason;
  }
}

export class BggBlockedError extends BggApiError {
  static [Symbol.hasInstance](v: unknown): v is BggBlockedError {
    return isBranded(this, BggBlockedError, v, 'BggBlockedError');
  }

  constructor(url: string, bodyPreview?: string) {
    super(
      403,
      url,
      'BGG refused the request (403). This is a block of the caller (for example an IP or bot filter), not a token problem',
      bodyPreview
    );
    brand(this, 'BggBlockedError');
    this.name = 'BggBlockedError';
  }
}

export class BggRateLimitError extends BggApiError {
  readonly retryAfterMs: number | undefined;
  readonly attempts: number;

  static [Symbol.hasInstance](v: unknown): v is BggRateLimitError {
    return isBranded(this, BggRateLimitError, v, 'BggRateLimitError');
  }

  constructor(
    statusCode: number,
    url: string,
    retryAfterMs: number | undefined,
    attempts: number
  ) {
    super(statusCode, url, `BGG rate-limited (status ${statusCode}) after ${attempts} retries`);
    brand(this, 'BggRateLimitError');
    this.name = 'BggRateLimitError';
    this.retryAfterMs = retryAfterMs;
    this.attempts = attempts;
  }

  /** @deprecated Use `retryAfterMs`. */
  get retryAfter(): number | undefined {
    return this.retryAfterMs;
  }
}

export class BggQueuedError extends BggApiError {
  readonly attempts: number;

  static [Symbol.hasInstance](v: unknown): v is BggQueuedError {
    return isBranded(this, BggQueuedError, v, 'BggQueuedError');
  }

  constructor(url: string, attempts: number) {
    super(202, url, `BGG queued response did not complete after ${attempts} retries`);
    brand(this, 'BggQueuedError');
    this.name = 'BggQueuedError';
    this.attempts = attempts;
  }
}

/** @deprecated Renamed to `BggQueuedError`. */
export const BggTimeoutError = BggQueuedError;
/** @deprecated Renamed to `BggQueuedError`. */
export type BggTimeoutError = BggQueuedError;

export class BggParseError extends Error {
  readonly bodyPreview?: string;
  readonly reason: BggParseErrorReason;
  readonly bodyKind?: 'html' | 'text';

  static [Symbol.hasInstance](v: unknown): v is BggParseError {
    return isBranded(this, BggParseError, v, 'BggParseError');
  }

  constructor(
    message: string,
    bodyPreview?: string,
    reason?: BggParseErrorReason,
    bodyKind?: 'html' | 'text'
  ) {
    super(message);
    brand(this, 'BggParseError');
    this.name = 'BggParseError';
    this.bodyPreview = bodyPreview?.substring(0, PREVIEW_MAX);
    this.reason = reason ?? 'malformed';
    this.bodyKind = bodyKind;
  }

  /** @deprecated Use `bodyPreview`. */
  get rawData(): string | undefined {
    return this.bodyPreview;
  }
}

export class BggRequestTimeoutError extends Error {
  readonly url: string;
  readonly timeoutMs: number;

  static [Symbol.hasInstance](v: unknown): v is BggRequestTimeoutError {
    return isBranded(this, BggRequestTimeoutError, v, 'BggRequestTimeoutError');
  }

  constructor(url: string, timeoutMs: number) {
    super(`BGG request timed out after ${timeoutMs} ms: ${url}`);
    brand(this, 'BggRequestTimeoutError');
    this.name = 'BggRequestTimeoutError';
    this.url = url;
    this.timeoutMs = timeoutMs;
  }
}

export class BggNetworkError extends Error {
  readonly url: string;
  readonly cause: unknown;

  static [Symbol.hasInstance](v: unknown): v is BggNetworkError {
    return isBranded(this, BggNetworkError, v, 'BggNetworkError');
  }

  constructor(url: string, cause: unknown) {
    const detail = cause instanceof Error ? cause.message : cause === undefined ? '' : String(cause);
    super(`BGG network error for ${url}${detail ? ': ' + detail : ''}`);
    brand(this, 'BggNetworkError');
    this.name = 'BggNetworkError';
    this.url = url;
    this.cause = cause;
  }
}

export class BggClientError extends Error {
  readonly endpoint: string;
  readonly cause?: Error;

  static [Symbol.hasInstance](v: unknown): v is BggClientError {
    return isBranded(this, BggClientError, v, 'BggClientError');
  }

  static is(value: unknown): value is BggClientError {
    return BggClientError[Symbol.hasInstance](value);
  }

  constructor(endpoint: string, cause?: Error) {
    super(
      `BGG client error for ${endpoint}${cause ? ': ' + cause.message : ''}`
    );
    brand(this, 'BggClientError');
    this.name = 'BggClientError';
    this.endpoint = endpoint;
    this.cause = cause;
  }

  get kind(): BggErrorKind {
    const c: unknown = this.cause;
    if (c instanceof BggAuthError) return 'auth';
    if (c instanceof BggBlockedError) return 'blocked';
    if (c instanceof BggRateLimitError) return 'rate-limited';
    if (c instanceof BggQueuedError) return 'queued-timeout';
    if (c instanceof BggApiError) {
      if (c.statusCode >= 500) return 'server';
      if (c.statusCode === 200) return 'bgg-error';
      return 'http';
    }
    if (c instanceof BggParseError) return c.reason === 'non-xml' ? 'non-xml' : 'parse';
    if (c instanceof BggRequestTimeoutError) return 'timeout';
    if (c instanceof BggNetworkError) return 'network';
    return 'unknown';
  }

  get statusCode(): number | undefined {
    const c: unknown = this.cause;
    return c instanceof BggApiError ? c.statusCode : undefined;
  }

  get retriable(): boolean {
    switch (this.kind) {
      case 'rate-limited':
      case 'queued-timeout':
      case 'server':
      case 'network':
      case 'timeout':
        return true;
      default:
        return false;
    }
  }
}

export class BggValidationError extends BggClientError {
  static [Symbol.hasInstance](v: unknown): v is BggValidationError {
    return isBranded(this, BggValidationError, v, 'BggValidationError');
  }

  constructor(endpoint: string, message: string) {
    super(endpoint);
    brand(this, 'BggValidationError');
    this.name = 'BggValidationError';
    this.message = `BGG request validation failed for ${endpoint}: ${message}`;
  }

  get kind(): BggErrorKind {
    return 'validation';
  }
}

export class BggAbortError extends BggClientError {
  /** The raw abort reason, which need not be an `Error`. */
  readonly reason: unknown;

  static [Symbol.hasInstance](v: unknown): v is BggAbortError {
    return isBranded(this, BggAbortError, v, 'BggAbortError');
  }

  constructor(endpoint: string, cause?: unknown) {
    super(endpoint, cause instanceof Error ? cause : undefined);
    brand(this, 'BggAbortError');
    this.name = 'BggAbortError';
    this.reason = cause;
    this.message = `BGG request aborted for ${endpoint}`;
  }

  get kind(): BggErrorKind {
    return 'aborted';
  }
}
