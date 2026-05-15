export class RawHttpError extends Error {
  readonly status: number;
  readonly url: string;
  readonly retryAfterMs: number | undefined;
  readonly bodyPreview: string | undefined;

  constructor(
    status: number,
    url: string,
    retryAfterMs: number | undefined,
    bodyPreview: string | undefined,
  ) {
    super(`HTTP ${status} ${url}`);
    this.name = 'RawHttpError';
    this.status = status;
    this.url = url;
    this.retryAfterMs = retryAfterMs;
    this.bodyPreview = bodyPreview;
  }
}
