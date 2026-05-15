export class BggApiError extends Error {
  readonly statusCode: number;
  readonly url: string;

  constructor(statusCode: number, url: string, message?: string) {
    super(message || `BGG API request failed with status ${statusCode}: ${url}`);
    this.name = 'BggApiError';
    this.statusCode = statusCode;
    this.url = url;
  }
}

export class BggParseError extends Error {
  readonly rawData?: string;

  constructor(message: string, rawData?: string) {
    super(message);
    this.name = 'BggParseError';
    this.rawData = rawData?.substring(0, 500);
  }
}

export class BggClientError extends Error {
  readonly endpoint: string;
  readonly cause?: Error;

  constructor(endpoint: string, cause?: Error) {
    super(
      `BGG client error for ${endpoint}${cause ? ': ' + cause.message : ''}`
    );
    this.name = 'BggClientError';
    this.endpoint = endpoint;
    this.cause = cause;
  }
}

export class BggTimeoutError extends BggApiError {
  readonly attempts: number;

  constructor(url: string, attempts: number) {
    super(202, url, `BGG queued response did not complete after ${attempts} retries`);
    this.name = 'BggTimeoutError';
    this.attempts = attempts;
  }
}

export class BggRateLimitError extends BggApiError {
  readonly retryAfter: number | undefined;
  readonly attempts: number;

  constructor(
    statusCode: number,
    url: string,
    retryAfter: number | undefined,
    attempts: number,
  ) {
    super(statusCode, url, `BGG rate-limited (status ${statusCode}) after ${attempts} retries`);
    this.name = 'BggRateLimitError';
    this.retryAfter = retryAfter;
    this.attempts = attempts;
  }
}
