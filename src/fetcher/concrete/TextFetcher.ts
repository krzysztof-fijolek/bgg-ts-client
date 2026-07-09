import fetch from 'isomorphic-unfetch';
import { IFetcher } from '../interface';
import { RawHttpError } from './RawHttpError';
import { normalizeBaseUrl } from '../../constants';

export class TextFetcher implements IFetcher<string, string> {
  readonly apiKey: string;
  readonly cookie: string | undefined;
  readonly baseUrl: string;

  constructor(apiKey: string, cookie?: string, baseUrl?: string) {
    this.apiKey = apiKey;
    this.cookie = cookie;
    this.baseUrl = normalizeBaseUrl(baseUrl);
  }

  async doFetch(query: string): Promise<string> {
    const headers: Record<string, string> = {
      Authorization: 'Bearer ' + this.apiKey,
    };
    if (this.cookie) {
      headers.Cookie = this.cookie;
    }
    const response = await fetch(query, { headers });

    if (response.ok && response.status !== 202) {
      return response.text();
    }

    const retryAfterMs = parseRetryAfter(response.headers?.get?.('Retry-After'));
    const bodyPreview = await response
      .text()
      .then((t) => (t || '').slice(0, 500))
      .catch(() => undefined);

    throw new RawHttpError(response.status, query, retryAfterMs, bodyPreview);
  }
}

function parseRetryAfter(header: string | null | undefined): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }
  const dateMs = Date.parse(header);
  if (Number.isFinite(dateMs)) {
    const delta = dateMs - Date.now();
    return delta > 0 ? delta : 0;
  }
  return undefined;
}
