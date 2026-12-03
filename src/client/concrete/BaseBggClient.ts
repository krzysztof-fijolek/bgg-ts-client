import { IDtoParser } from "../../dto";
import { BggAbortError, BggAuthError, BggClientError, BggValidationError } from "../../errors";
import type { DeferredFetch, IFetcher } from "../../fetcher";
import { cookieSecrets } from "../../fetcher/concrete/redact";
import { abortReason, firstAborted } from "../../fetcher/concrete/abort";
import { IQueryBuilder } from "../../query";
import { validateRequest, validateRequestOptions } from "../../query/validateRequest";
import { IResponseParser } from "../../responseparser";
import { hasUnsafeHeaderChars, isBggHost, normalizeBaseUrl, resolveApiKey, unsafeHeaderValueMessage } from "../../constants";
import type { IterateOptions, RequestOptions } from "../dto/RequestOptions";

/**
 * Client-wide settings an endpoint client enforces itself, above the fetcher
 * chain. BggClient always supplies it; an endpoint client built without one
 * (a test double, a custom IFetcher) skips the client-level checks.
 */
export interface EndpointContext {
    /** The client key; a call with no key resolved to a BGG host is refused. */
    readonly apiKey?: string;
    /** The client cookie; masked, with the key, out of errors built from a response body. */
    readonly cookie?: string;
    /** Client-wide cancellation. */
    readonly signal?: AbortSignal;
}

/**
 * One endpoint. `TParsed` is what the DTO parser yields; `TResponse` is what
 * `query` resolves to, shaped from it by `toResponse`.
 */
export abstract class BaseBggClient<TRequest extends object, TParsed, TResponse = TParsed> {
    readonly resource: string;
    readonly builder: IQueryBuilder<TRequest>;
    readonly fetcher: IFetcher<string, string>;
    readonly responseParser: IResponseParser<string, any>;
    readonly dtoParser: IDtoParser<TParsed>;
    protected readonly endpointName: string;
    protected readonly context: EndpointContext | undefined;

    constructor(
        endpointName: string,
        builder: IQueryBuilder<TRequest>,
        fetcher: IFetcher<string, string>,
        responseParser: IResponseParser<string, any>,
        dtoParser: IDtoParser<TParsed>,
        context?: EndpointContext
    ) {
        this.endpointName = endpointName;
        // Fetchers normalize their own baseUrl, but a third-party IFetcher may not.
        this.resource = `${normalizeBaseUrl(fetcher.baseUrl)}/${endpointName}`;
        this.builder = builder;
        this.fetcher = fetcher;
        this.responseParser = responseParser;
        this.dtoParser = dtoParser;
        this.context = context;
    }

    async query(request: TRequest, options?: RequestOptions): Promise<TResponse> {
        const callOptions = options ?? {};
        return this.guard(async () => {
            this.validate(request);
            return this.toResponse(await this.internalQuery(request, callOptions), request);
        }, callOptions);
    }

    /**
     * The synchronous part of `iterate()`: the per-call options and the
     * request are checked here, before anything is fetched, so `iterate()`
     * throws (and `queryAll` rejects with) a BggValidationError, never a raw
     * TypeError.
     */
    protected iterateSetup(request: TRequest, options: IterateOptions | undefined): {
        maxPages: number | undefined;
        callOptions: RequestOptions;
        startPage: number;
    } {
        validateRequestOptions(this.endpointName, options);
        this.validate(request);
        const { maxPages, ...callOptions } = options ?? {};
        return { maxPages, callOptions, startPage: (request as { page?: number }).page ?? 1 };
    }

    /** Shapes the parsed DTO into what `query` resolves to. The default passes it through. */
    protected toResponse(parsed: TParsed, _request: TRequest): TResponse {
        return parsed as unknown as TResponse;
    }

    /**
     * Every public entry point funnels through here so the error contract is
     * identical across them: anything that escapes is a BggClientError. A
     * failure while the call or client signal is aborted becomes BggAbortError.
     */
    protected async guard<T>(run: () => Promise<T>, options: RequestOptions): Promise<T> {
        try {
            return await run();
        } catch (error) {
            if (error instanceof BggClientError) throw error;
            const aborted = firstAborted([options.signal, this.context?.signal]);
            if (aborted) throw new BggAbortError(this.endpointName, abortReason(aborted));
            throw new BggClientError(this.endpointName, error instanceof Error ? error : undefined);
        }
    }

    /**
     * Structure check, run first in every entry point: it precedes preflight,
     * so a malformed request is reported even when no token is configured.
     */
    protected validate(request: TRequest): void {
        validateRequest(this.endpointName, request as Record<string, unknown>);
    }

    protected async internalQuery(request: TRequest, options: RequestOptions): Promise<TParsed> {
        const querystring = this.builder.build(request);
        const url = `${this.resource}?${querystring}`;
        this.preflight(url, options);
        const fetched = await this.fetchDeferred(url, options);
        const root = ENDPOINT_ROOTS[this.endpointName];
        const jsonData = await this.responseParser.parseResponse(fetched.body, {
            url,
            secrets: [
                resolveApiKey(options.apiKey, this.context?.apiKey),
                ...cookieSecrets(options.cookie ?? this.context?.cookie),
            ],
            root,
            errorRootIsNotFound: ERROR_ROOT_IS_NOT_FOUND.has(this.endpointName),
        });
        const parsed = this.dtoParser.parse(jsonData);
        // Cached only now, and only the endpoint's data: not a not-found <error>.
        if (root === undefined || jsonData?.[root] !== undefined) fetched.commit();
        return parsed;
    }

    private async fetchDeferred(url: string, options: RequestOptions): Promise<DeferredFetch<string>> {
        if (this.fetcher.doFetchDeferred) return this.fetcher.doFetchDeferred(url, options);
        return { body: await this.fetcher.doFetch(url, options), commit: () => undefined };
    }

    /**
     * Checks that run before the fetcher chain, so no cache, throttle or retry
     * layer can see the call: an aborted signal, a per-call credential that
     * cannot be sent as a header, and a BGG host with no key (spec §1.3.1:
     * `fetch` is never invoked).
     */
    private preflight(url: string, options: RequestOptions): void {
        validateRequestOptions(this.endpointName, options);
        const context = this.context;
        const aborted = firstAborted([options.signal, context?.signal]);
        if (aborted) throw abortReason(aborted);
        // fetch would reject these with a message quoting the value. A blank
        // per-call key is never sent, so it is left to resolveApiKey.
        if (typeof options.apiKey === 'string' && options.apiKey.trim() !== '' && hasUnsafeHeaderChars(options.apiKey)) {
            throw new BggValidationError(this.endpointName, unsafeHeaderValueMessage('apiKey'));
        }
        if (typeof options.cookie === 'string' && hasUnsafeHeaderChars(options.cookie)) {
            throw new BggValidationError(this.endpointName, unsafeHeaderValueMessage('cookie'));
        }
        if (!context) return;
        if (!resolveApiKey(options.apiKey, context.apiKey) && isBggHost(url)) {
            throw new BggAuthError(url, 'missing-token');
        }
    }
}

/** The root element each endpoint answers with; any other root rejects (see XmlResponseParser). */
const ENDPOINT_ROOTS: Readonly<Record<string, string>> = {
    thing: 'items',
    family: 'items',
    hot: 'items',
    search: 'items',
    collection: 'items',
    plays: 'plays',
    user: 'user',
    guild: 'guild',
    forum: 'forum',
    forumlist: 'forums',
    thread: 'thread',
};

/** Endpoints where BGG's root `<error message="…"/>` means "not found" (verified live, plan Task 4c). */
const ERROR_ROOT_IS_NOT_FOUND: ReadonlySet<string> = new Set(['thread', 'guild']);

/**
 * forumlist, forum, thread, user and guild: one id or name per request, so
 * `query` resolves to that entity, or `undefined` when BGG does not have it
 * (the parser drops not-found items).
 */
export abstract class SingleEntityBggClient<TRequest extends object, TItem>
    extends BaseBggClient<TRequest, TItem[], TItem | undefined> {
    protected toResponse(items: TItem[]): TItem | undefined {
        return items[0];
    }
}
