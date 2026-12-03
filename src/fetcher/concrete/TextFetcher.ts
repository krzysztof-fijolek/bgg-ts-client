import type { IFetcher, FetchLike, FetchResponseLike } from '../interface';
import type { RequestOptions } from '../../client/dto/RequestOptions';
import { RawHttpError } from './RawHttpError';
import { abortReason, firstAborted } from './abort';
import { cookieSecrets, redactError, redactSecrets } from './redact';
import { DEFAULT_TIMEOUT_MS, isBggHost, normalizeBaseUrl, resolveApiKey } from '../../constants';
import { BggAuthError, BggNetworkError, BggRequestTimeoutError } from '../../errors';
import { VERSION } from '../../version';

export interface TextFetcherConfig {
  apiKey?: string;
  cookie?: string;
  baseUrl?: string;
  /** Defaults to `globalThis.fetch`, looked up on every call. */
  fetch?: FetchLike;
  /** Extra headers. Authorization, Cookie and User-Agent (any letter case) are dropped. */
  headers?: Record<string, string>;
  /** Defaults to `bgg-ts-client/<VERSION>`; never sent from browsers or web workers. `false` sends none. */
  userAgent?: string | false;
  /** Per-attempt timeout in ms. Defaults to DEFAULT_TIMEOUT_MS; `0` disables it. */
  timeoutMs?: number;
  /** Client-wide cancellation. */
  signal?: AbortSignal;
}

/** Header names the client owns; user `headers` cannot set them. Compared lower-cased. */
const PROTECTED_HEADERS = new Set(['authorization', 'cookie', 'user-agent']);

/**
 * The bottom of the transport chain: one HTTP attempt.
 *
 * - Throws `RawHttpError` for any non-2xx status and for 202 (BGG's "queued").
 * - Throws `BggNetworkError` when `fetch` rejects or the body read fails.
 * - Throws `BggRequestTimeoutError` when the attempt exceeds its timeout.
 * - Throws the signal's own reason when the per-call or client signal aborts;
 *   `BaseBggClient.guard` turns that into `BggAbortError`.
 */
export class TextFetcher implements IFetcher<string, string> {
  readonly baseUrl: string;
  private readonly apiKey: string | undefined;
  private readonly cookie: string | undefined;
  private readonly fetchImpl: FetchLike;
  private readonly extraHeaders: Record<string, string>;
  private readonly userAgent: string | false;
  private readonly timeoutMs: number;
  private readonly signal: AbortSignal | undefined;

  constructor(config: TextFetcherConfig = {}) {
    this.baseUrl = normalizeBaseUrl(config.baseUrl);
    this.apiKey = config.apiKey;
    this.cookie = config.cookie;
    // Resolved per call, so a fetch installed or patched after construction (msw, test doubles) is used.
    this.fetchImpl = config.fetch ?? ((url, init) => globalThis.fetch(url, init));
    this.extraHeaders = withoutProtectedHeaders(config.headers);
    this.userAgent = config.userAgent ?? `bgg-ts-client/${VERSION}`;
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.signal = config.signal;
  }

  async doFetch(url: string, options: RequestOptions = {}): Promise<string> {
    const apiKey = resolveApiKey(options.apiKey, this.apiKey);
    // BaseBggClient refuses this before the fetcher chain; repeated here so the
    // transport on its own never sends a key-less request to BGG.
    if (!apiKey && isBggHost(url)) {
      throw new BggAuthError(url, 'missing-token');
    }
    const cookie = options.cookie ?? this.cookie;
    const headers = this.buildHeaders(apiKey, cookie);
    const secrets = [apiKey, ...cookieSecrets(cookie)];
    const attempt = new Attempt(url, [options.signal, this.signal], options.timeoutMs ?? this.timeoutMs, secrets);
    // Called unbound: browsers and Workers throw "Illegal invocation" when a
    // native fetch runs with any receiver other than the global object.
    const fetchImpl = this.fetchImpl;

    try {
      attempt.throwIfAborted();

      let response: FetchResponseLike;
      try {
        response = await attempt.race(fetchImpl(url, { method: 'GET', headers, signal: attempt.signal }));
      } catch (err) {
        throw attempt.failure(err);
      }

      if (response.ok && response.status !== 202) {
        try {
          return await attempt.race(response.text());
        } catch (err) {
          throw attempt.failure(err);
        }
      }

      const retryAfterMs = parseRetryAfter(response.headers?.get?.('Retry-After'));
      // Masked before truncation, so a secret cut at the boundary cannot leak
      // in part. A proxy that echoes the request would otherwise expose it.
      const bodyPreview = await attempt
        .race(response.text())
        .then((t) => redactSecrets(t || '', secrets).slice(0, 500))
        .catch(() => undefined);

      throw new RawHttpError(response.status, url, retryAfterMs, bodyPreview);
    } finally {
      attempt.dispose();
    }
  }

  /** Precedence: user headers, then User-Agent, then Authorization and Cookie. */
  private buildHeaders(apiKey: string | undefined, cookie: string | undefined): Record<string, string> {
    const headers: Record<string, string> = { ...this.extraHeaders };
    if (this.userAgent && !isBrowserRuntime()) {
      headers['User-Agent'] = this.userAgent;
    }
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
    if (cookie) {
      headers.Cookie = cookie;
    }
    return headers;
  }
}

/**
 * One attempt's cancellation: an internal AbortController fed by the timeout
 * and by the per-call and client signals, fanned in by hand (no
 * `AbortSignal.any`, which Node 18 lacks). `race` also settles a `fetch` that
 * ignores its signal.
 */
class Attempt {
  readonly signal: AbortSignal | undefined;
  private readonly sources: ReadonlyArray<AbortSignal | undefined>;
  private readonly timeoutError: BggRequestTimeoutError | undefined;
  private timedOut = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly cleanups: Array<() => void> = [];

  constructor(
    private readonly url: string,
    sources: ReadonlyArray<AbortSignal | undefined>,
    timeoutMs: number,
    /** The credentials this attempt sends; masked out of any wrapped error. */
    private readonly secrets: ReadonlyArray<string | undefined>,
  ) {
    this.sources = sources;
    const external = sources.filter((s): s is AbortSignal => !!s);
    const hasTimeout = timeoutMs > 0;
    if (!hasTimeout && external.length === 0) return;

    const controller = new AbortController();
    this.signal = controller.signal;

    for (const source of external) {
      const onAbort = () => controller.abort(abortReason(source));
      source.addEventListener('abort', onAbort, { once: true });
      this.cleanups.push(() => source.removeEventListener('abort', onAbort));
    }

    if (hasTimeout) {
      const timeoutError = new BggRequestTimeoutError(url, timeoutMs);
      this.timeoutError = timeoutError;
      this.timer = setTimeout(() => {
        this.timedOut = true;
        controller.abort(timeoutError);
      }, timeoutMs);
    }
  }

  throwIfAborted(): void {
    const aborted = firstAborted(this.sources);
    if (aborted) throw abortReason(aborted);
  }

  /** Settles with `promise`, or rejects as soon as the attempt's signal aborts. */
  race<T>(promise: Promise<T>): Promise<T> {
    const signal = this.signal;
    if (!signal) return promise;
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => reject(abortReason(signal));
      signal.addEventListener('abort', onAbort, { once: true });
      if (signal.aborted) onAbort();
      promise.then(
        (value) => {
          signal.removeEventListener('abort', onAbort);
          resolve(value);
        },
        (err) => {
          signal.removeEventListener('abort', onAbort);
          reject(err);
        },
      );
    });
  }

  /** What a failed fetch or body read becomes: timeout, the abort reason, or a network error. */
  failure(err: unknown): unknown {
    if (this.timedOut && this.timeoutError) return this.timeoutError;
    const aborted = firstAborted(this.sources);
    if (aborted) return abortReason(aborted);
    return new BggNetworkError(this.url, redactError(err, this.secrets));
  }

  dispose(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    for (const cleanup of this.cleanups) cleanup();
  }
}

function withoutProtectedHeaders(headers: Record<string, string> | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers ?? {})) {
    if (!PROTECTED_HEADERS.has(name.toLowerCase())) result[name] = value;
  }
  return result;
}

/**
 * Browsers and web workers own the User-Agent header. `navigator` alone is
 * not a signal: Node 21+, Deno, Bun and Cloudflare Workers all define it.
 * Cloudflare Workers also define `WorkerGlobalScope` (their global scope is a
 * ServiceWorkerGlobalScope) but are a server runtime, recognised by their
 * documented `navigator.userAgent` of `Cloudflare-Workers`.
 */
function isBrowserRuntime(): boolean {
  const g = globalThis as { document?: unknown; WorkerGlobalScope?: unknown; navigator?: { userAgent?: unknown } };
  if (typeof g.document !== 'undefined') return true;
  if (typeof g.WorkerGlobalScope === 'undefined') return false;
  return g.navigator?.userAgent !== 'Cloudflare-Workers';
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
