import { IDtoParser } from "../../dto";
import { BggAbortError, BggAuthError, BggClientError, BggValidationError } from "../../errors";
import { IFetcher } from "../../fetcher";
import { abortReason, firstAborted } from "../../fetcher/concrete/abort";
import { IQueryBuilder } from "../../query";
import { validateRequest } from "../../query/validateRequest";
import { IResponseParser } from "../../responseparser";
import { hasUnsafeHeaderChars, isBggHost, normalizeBaseUrl, resolveApiKey, unsafeHeaderValueMessage } from "../../constants";
import type { RequestOptions } from "../dto/RequestOptions";

/**
 * Client-wide settings an endpoint client enforces itself, above the fetcher
 * chain. BggClient always supplies it; an endpoint client built without one
 * (a test double, a custom IFetcher) skips the client-level checks.
 */
export interface EndpointContext {
    /** The client key; a call with no key resolved to a BGG host is refused. */
    readonly apiKey?: string;
    /** Client-wide cancellation. */
    readonly signal?: AbortSignal;
}

export abstract class BaseBggClient<TRequest extends object, TResponse> {
    readonly resource: string;
    readonly builder: IQueryBuilder<TRequest>;
    readonly fetcher: IFetcher<string, string>;
    readonly responseParser: IResponseParser<string, any>;
    readonly dtoParser: IDtoParser<TResponse>;
    protected readonly endpointName: string;
    protected readonly context: EndpointContext | undefined;

    constructor(
        endpointName: string,
        builder: IQueryBuilder<TRequest>,
        fetcher: IFetcher<string, string>,
        responseParser: IResponseParser<string, any>,
        dtoParser: IDtoParser<TResponse>,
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
        return this.guard(() => {
            this.validate(request);
            return this.internalQuery(request, callOptions);
        }, callOptions);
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

    protected async internalQuery(request: TRequest, options: RequestOptions): Promise<TResponse> {
        const querystring = this.builder.build(request);
        const url = `${this.resource}?${querystring}`;
        this.preflight(url, options);
        const xml = await this.fetcher.doFetch(url, options);
        const jsonData = await this.responseParser.parseResponse(xml, { url });
        return this.dtoParser.parse(jsonData);
    }

    /**
     * Checks that run before the fetcher chain, so no cache, throttle or retry
     * layer can see the call: an aborted signal, a per-call credential that
     * cannot be sent as a header, and a BGG host with no key (spec §1.3.1:
     * `fetch` is never invoked).
     */
    private preflight(url: string, options: RequestOptions): void {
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
