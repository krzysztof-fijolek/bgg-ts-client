import type { RetryOptions } from '../../fetcher';

export interface BggClientOptions {
  apiKey: string;
  /** Optional cookie string sent on every request — needed for private collections. */
  cookie?: string;
  /** Optional retry policy overrides; defaults from DEFAULT_RETRY_OPTIONS apply where omitted. */
  retry?: RetryOptions;
  /**
   * Override the API host. Defaults to BGG_API_BASE_URL. Point this at a proxy
   * you control to use the client from a browser, where BGG's lack of CORS
   * headers blocks direct calls. Trailing slashes are ignored.
   */
  baseUrl?: string;
}
