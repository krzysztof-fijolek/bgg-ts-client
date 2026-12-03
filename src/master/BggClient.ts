import { BggThingClient, BggFamilyClient, BggForumlistClient, BggForumClient, BggThreadClient, BggUserClient, BggGuildClient, BggPlaysClient, BggCollectionClient, BggSearchClient, BggHotClient } from "../client";
import type { EndpointClient, BatchEndpointClient, PagedEndpointClient } from "../client/interface/EndpointClients";
import type { EndpointContext } from "../client/concrete/BaseBggClient";
import { BggClientOptions } from "../client/dto/BggClientOptions";
import { BggFamilyDtoParser, BggThingDtoParser, BggForumlistDtoParser, BggForumDtoParser, BggThreadDtoParser, BggUserDtoParser, BggGuildDtoParser, BggPlayDtoParser, BggCollectionDtoParser, BggSearchDtoParser, BggHotDtoParser } from "../dto";
import type { BggPlayDto, BggForumThreadDto, BggGuildMemberDto, BggThingDto, BggFamilyDto, BggForumlistDto, BggForumDto, BggThreadDto, BggUserDto, BggGuildDto, BggPlaysDto, BggCollectionDto, BggSearchDto, BggHotDto } from "../dto";
import { IFetcher, TextFetcher, RetryingFetcher, ThrottlingFetcher, CachingFetcher, IntervalLimiter, resolveRetryOptions } from "../fetcher";
import { MemoryCache } from "../cache";
import type { Limiter } from "../fetcher";
import { getDefaultLimiter } from "../fetcher/defaultLimiters";
import { IRequestPaginator, RequestPaginator } from "../paginator";
import { GenericQueryBuilder } from "../query";
import { IFamilyRequest, IForumlistRequest, IThingRequest, IForumRequest, IThreadRequest, IUserRequest, IGuildRequest, IPlaysRequest, ICollectionRequest, ISearchRequest, IHotRequest } from "../request";
import { IResponseParser, XmlResponseParser } from "../responseparser";
import { BggValidationError } from "../errors";
import { hasUnsafeHeaderChars, isValidHeaderName, MAX_TIMER_MS, normalizeBaseUrl, unsafeHeaderValueMessage, warnIfInsecureBaseUrl } from "../constants";

/**
 * @description Expose all clients to interact with Bgg api.
 * @class BggClient
 */
export class BggClient {

    // Typed with the public endpoint interfaces (contract §1.4).
    readonly thing: BatchEndpointClient<IThingRequest, BggThingDto>;
    readonly family: BatchEndpointClient<IFamilyRequest, BggFamilyDto>;
    readonly forumlist: EndpointClient<IForumlistRequest, BggForumlistDto | undefined>;
    readonly forum: PagedEndpointClient<IForumRequest, BggForumDto | undefined, BggForumThreadDto>;
    readonly thread: EndpointClient<IThreadRequest, BggThreadDto | undefined>;
    readonly user: EndpointClient<IUserRequest, BggUserDto | undefined>;
    readonly guild: PagedEndpointClient<IGuildRequest, BggGuildDto | undefined, BggGuildMemberDto>;
    readonly plays: PagedEndpointClient<IPlaysRequest, BggPlaysDto, BggPlayDto>;
    /** @deprecated Use `plays`. The same object. */
    readonly play: PagedEndpointClient<IPlaysRequest, BggPlaysDto, BggPlayDto>;
    readonly collection: EndpointClient<ICollectionRequest, BggCollectionDto>;
    readonly search: EndpointClient<ISearchRequest, BggSearchDto>;
    readonly hot: EndpointClient<IHotRequest, BggHotDto[]>;

    private constructor(options: BggClientOptions) {
        const baseUrl = normalizeBaseUrl(options.baseUrl);
        warnIfInsecureBaseUrl(baseUrl, options.apiKey !== undefined || options.cookie !== undefined);
        const inner = new TextFetcher({
            apiKey: options.apiKey,
            cookie: options.cookie,
            baseUrl,
            fetch: options.fetch,
            headers: options.headers,
            userAgent: options.userAgent,
            timeoutMs: options.timeoutMs,
            signal: options.signal,
        });
        const limiter = BggClient.resolveLimiter(options.throttle, baseUrl);
        const throttled: IFetcher<string, string> = limiter
            ? new ThrottlingFetcher(inner, limiter, { signal: options.signal })
            : inner;
        const retrying: IFetcher<string, string> = new RetryingFetcher(
            throttled,
            resolveRetryOptions(options.retry),
            { signal: options.signal, limiter },
        );
        // Outermost, so a hit costs no throttle slot and no retry.
        const fetcher: IFetcher<string, string> = options.cache
            ? new CachingFetcher(retrying, {
                adapter: options.cache.adapter ?? new MemoryCache(),
                ttlMs: options.cache.ttlMs ?? DEFAULT_CACHE_TTL_MS,
                key: options.cache.key ?? defaultCacheKey,
                cookie: options.cookie,
                signal: options.signal,
            })
            : retrying;
        const responseParser: IResponseParser<string, any> = new XmlResponseParser(options.parse);
        const paginator: IRequestPaginator = new RequestPaginator();
        // Enforced by every endpoint client before the fetcher chain.
        const context: EndpointContext = { apiKey: options.apiKey, cookie: options.cookie, signal: options.signal };

        this.thing = new BggThingClient(new GenericQueryBuilder<IThingRequest>(), fetcher, responseParser, new BggThingDtoParser(), paginator, context);
        this.family = new BggFamilyClient(new GenericQueryBuilder<IFamilyRequest>(), fetcher, responseParser, new BggFamilyDtoParser(), paginator, context);
        this.forumlist = new BggForumlistClient(new GenericQueryBuilder<IForumlistRequest>(), fetcher, responseParser, new BggForumlistDtoParser(), context);
        this.forum = new BggForumClient(new GenericQueryBuilder<IForumRequest>(), fetcher, responseParser, new BggForumDtoParser(), context);
        this.thread = new BggThreadClient(new GenericQueryBuilder<IThreadRequest>(), fetcher, responseParser, new BggThreadDtoParser(), context);
        this.user = new BggUserClient(new GenericQueryBuilder<IUserRequest>(), fetcher, responseParser, new BggUserDtoParser(), context);
        this.guild = new BggGuildClient(new GenericQueryBuilder<IGuildRequest>(), fetcher, responseParser, new BggGuildDtoParser(), context);
        this.plays = new BggPlaysClient(new GenericQueryBuilder<IPlaysRequest>(), fetcher, responseParser, new BggPlayDtoParser(), context);
        this.play = this.plays;
        this.collection = new BggCollectionClient(new GenericQueryBuilder<ICollectionRequest>(), fetcher, responseParser, new BggCollectionDtoParser(), context);
        this.search = new BggSearchClient(new GenericQueryBuilder<ISearchRequest>(), fetcher, responseParser, new BggSearchDtoParser(), context);
        this.hot = new BggHotClient(new GenericQueryBuilder<IHotRequest>(), fetcher, responseParser, new BggHotDtoParser(), context);
    }

    /**
     * Omitted: the default limiter shared by every client of this baseUrl.
     * A Limiter is used as given; `{ minIntervalMs }` is private to this
     * client; `false` turns throttling off.
     */
    private static resolveLimiter(throttle: BggClientOptions['throttle'], baseUrl: string): Limiter | undefined {
        if (throttle === false) return undefined;
        if (throttle === undefined) return getDefaultLimiter(baseUrl);
        if (isLimiter(throttle)) return throttle;
        return new IntervalLimiter(throttle);
    }

    /**
     * Construction errors throw synchronously as BggValidationError('client').
     * A missing apiKey is fine: a per-call key may supply it, and a proxy may
     * need none. A blank one is not, since it is almost always an unset env var.
     */
    private static validate(options: BggClientOptions | undefined): BggClientOptions {
        const opts = options ?? {};
        if (opts.apiKey !== undefined) {
            if (typeof opts.apiKey !== 'string') {
                throw new BggValidationError('client', 'apiKey must be a string');
            }
            if (opts.apiKey.trim() === '') {
                throw new BggValidationError(
                    'client',
                    'apiKey is blank. Omit it, or pass the application token from https://boardgamegeek.com/applications'
                );
            }
        }
        // Type checks name the option, never its value: it may be a secret.
        const bad = (name: string, expected: string) =>
            new BggValidationError('client', `${name} must be ${expected}`);
        if (opts.cookie !== undefined && typeof opts.cookie !== 'string') throw bad('cookie', 'a string');
        if (opts.baseUrl !== undefined && typeof opts.baseUrl !== 'string') throw bad('baseUrl', 'a string');
        if (opts.fetch !== undefined && typeof opts.fetch !== 'function') throw bad('fetch', 'a function');
        if (opts.headers !== undefined) {
            const h = opts.headers as unknown;
            if (typeof h !== 'object' || h === null || Array.isArray(h)) throw bad('headers', 'an object of string values');
            for (const [name, value] of Object.entries(h)) {
                // fetch would throw on every attempt, and that TypeError is retried as a network error.
                if (!isValidHeaderName(name)) {
                    throw new BggValidationError('client', `headers: ${JSON.stringify(name)} is not a valid header name`);
                }
                if (typeof value !== 'string') throw bad(`headers["${name}"]`, 'a string');
            }
        }
        if (opts.userAgent !== undefined && typeof opts.userAgent !== 'string' && opts.userAgent !== false) {
            throw bad('userAgent', 'a string or false');
        }
        if (typeof opts.userAgent === 'string' && hasUnsafeHeaderChars(opts.userAgent)) {
            throw new BggValidationError('client', unsafeHeaderValueMessage('userAgent'));
        }
        if (opts.timeoutMs !== undefined && !isTimerValue(opts.timeoutMs)) {
            throw bad('timeoutMs', `a non-negative number up to ${MAX_TIMER_MS}`);
        }
        if (opts.signal !== undefined) {
            const sg = opts.signal as unknown as { aborted?: unknown; addEventListener?: unknown } | null;
            if (typeof sg !== 'object' || sg === null || typeof sg.aborted !== 'boolean' || typeof sg.addEventListener !== 'function') {
                throw bad('signal', 'an AbortSignal');
            }
        }
        if (opts.retry !== undefined && (typeof opts.retry !== 'object' || opts.retry === null || Array.isArray(opts.retry))) {
            throw bad('retry', 'an object');
        }
        for (const bucket of ['queued', 'rateLimited', 'serverError', 'networkError'] as const) {
            const policy = (opts.retry as Record<string, unknown> | undefined)?.[bucket];
            if (policy === undefined) continue;
            if (typeof policy !== 'object' || policy === null || Array.isArray(policy)) {
                throw bad(`retry.${bucket}`, 'an object');
            }
            // An undefined field keeps its default; anything else must be usable,
            // or a NaN or negative budget would retry without end.
            const { maxAttempts, baseDelayMs, maxDelayMs } = policy as Record<string, unknown>;
            if (maxAttempts !== undefined && !(isTimerValue(maxAttempts) && Number.isInteger(maxAttempts))) {
                throw bad(`retry.${bucket}.maxAttempts`, 'a non-negative integer');
            }
            for (const [field, value] of [['baseDelayMs', baseDelayMs], ['maxDelayMs', maxDelayMs]] as const) {
                if (value !== undefined && !isTimerValue(value)) {
                    throw bad(`retry.${bucket}.${field}`, `a non-negative number up to ${MAX_TIMER_MS}`);
                }
            }
        }
        const maxRetryAfterMs = (opts.retry as { maxRetryAfterMs?: unknown } | undefined)?.maxRetryAfterMs;
        if (maxRetryAfterMs !== undefined && (typeof maxRetryAfterMs !== 'number' || Number.isNaN(maxRetryAfterMs) || maxRetryAfterMs < 0)) {
            throw bad('retry.maxRetryAfterMs', 'a non-negative number');
        }
        if (opts.throttle !== undefined && opts.throttle !== false) {
            const th = opts.throttle as unknown;
            if (typeof th !== 'object' || th === null || Array.isArray(th)) {
                throw bad('throttle', 'false, a Limiter or { minIntervalMs }');
            }
            if ('acquire' in th) {
                const { acquire, pause } = th as { acquire?: unknown; pause?: unknown };
                if (typeof acquire !== 'function' || (pause !== undefined && typeof pause !== 'function')) {
                    throw bad('throttle', 'false, a Limiter or { minIntervalMs }');
                }
            } else {
                const ms = (th as { minIntervalMs?: unknown }).minIntervalMs;
                if (ms !== undefined && (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0)) {
                    throw bad('throttle.minIntervalMs', 'a non-negative number');
                }
            }
        }
        if (opts.cache !== undefined && opts.cache !== false) {
            const c = opts.cache as unknown;
            if (typeof c !== 'object' || c === null || Array.isArray(c)) throw bad('cache', 'false or { adapter?, ttlMs?, key? }');
            const { adapter, ttlMs, key } = c as { adapter?: unknown; ttlMs?: unknown; key?: unknown };
            if (adapter !== undefined) {
                const a = adapter as { getItem?: unknown; setItem?: unknown; removeItem?: unknown } | null;
                if (typeof a !== 'object' || a === null || typeof a.getItem !== 'function' || typeof a.setItem !== 'function'
                    || (a.removeItem !== undefined && typeof a.removeItem !== 'function')) {
                    throw bad('cache.adapter', 'an object with getItem and setItem functions');
                }
            }
            if (ttlMs !== undefined && (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs < 0)) {
                throw bad('cache.ttlMs', 'a non-negative number');
            }
            if (key !== undefined && typeof key !== 'function') throw bad('cache.key', 'a function');
        }
        if (opts.parse !== undefined) {
            const pr = opts.parse as unknown;
            if (typeof pr !== 'object' || pr === null || Array.isArray(pr)) throw bad('parse', 'an object');
            const d = (pr as { decodeHtmlEntities?: unknown }).decodeHtmlEntities;
            if (d !== undefined && typeof d !== 'boolean') throw bad('parse.decodeHtmlEntities', 'a boolean');
        }
        // fetch would reject these with a message quoting the value, so they
        // are refused here, without echoing it.
        if (typeof opts.apiKey === 'string' && hasUnsafeHeaderChars(opts.apiKey)) {
            throw new BggValidationError('client', unsafeHeaderValueMessage('apiKey'));
        }
        if (typeof opts.cookie === 'string' && hasUnsafeHeaderChars(opts.cookie)) {
            throw new BggValidationError('client', unsafeHeaderValueMessage('cookie'));
        }
        for (const [name, value] of Object.entries(opts.headers ?? {})) {
            if (typeof value === 'string' && hasUnsafeHeaderChars(value)) {
                throw new BggValidationError('client', unsafeHeaderValueMessage(`headers["${name}"]`));
            }
        }
        try {
            normalizeBaseUrl(opts.baseUrl);
        } catch (err) {
            throw new BggValidationError('client', (err as Error).message);
        }
        if (opts.fetch === undefined && typeof globalThis.fetch !== 'function') {
            throw new BggValidationError('client', 'No global fetch: pass options.fetch');
        }
        return opts;
    }

    /**
     * Builds a new, independent client on every call. Create the client once
     * in a module and reuse it: it holds its own cache and any private limiter.
     */
    static Create(options?: BggClientOptions): BggClient {
        return new BggClient(BggClient.validate(options));
    }
}

/** `cache: {}` keeps a body for one hour. */
const DEFAULT_CACHE_TTL_MS = 3_600_000;

/** The URL alone: credentials travel in headers, so they never reach the key. */
const defaultCacheKey = (url: string): string => 'bgg:' + url;

/** A finite, non-negative number that setTimeout honours. */
function isTimerValue(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_TIMER_MS;
}

/** A caller-supplied Limiter, as opposed to ThrottleOptions: it has `acquire`. */
function isLimiter(throttle: object): throttle is Limiter {
    return typeof (throttle as { acquire?: unknown }).acquire === 'function';
}
