import { BggThingClient, BggFamilyClient, BggForumlistClient, BggForumClient, BggThreadClient, BggUserClient, BggGuildClient, BggPlayClient, BggCollectionClient, BggSearchClient, BggHotClient, IProgressCapability } from "../client";
import type { EndpointClient } from "../client/interface/EndpointClients";
import type { EndpointContext } from "../client/concrete/BaseBggClient";
import { BggClientOptions } from "../client/dto/BggClientOptions";
import { BggFamilyDtoParser, BggThingDtoParser, BggForumlistDtoParser, BggForumDtoParser, BggThreadDtoParser, BggUserDtoParser, BggGuildDtoParser, BggPlayDtoParser, BggCollectionDtoParser, BggSearchDtoParser, BggHotDtoParser } from "../dto";
import type { BggThingDto, BggFamilyDto, BggForumlistDto, BggForumDto, BggThreadDto, BggUserDto, BggGuildDto, BggPlaysDto, BggCollectionDto, BggSearchDto, BggHotDto } from "../dto";
import { IFetcher, TextFetcher, RetryingFetcher, resolveRetryOptions } from "../fetcher";
import { IRequestPaginator, RequestPaginator } from "../paginator";
import { GenericQueryBuilder } from "../query";
import { IFamilyRequest, IForumlistRequest, IThingRequest, IForumRequest, IThreadRequest, IUserRequest, IGuildRequest, IPlaysRequest, ICollectionRequest, ISearchRequest, IHotRequest } from "../request";
import { IResponseParser, XmlResponseParser } from "../responseparser";
import { BggValidationError } from "../errors";
import { hasUnsafeHeaderChars, normalizeBaseUrl, unsafeHeaderValueMessage, warnIfInsecureBaseUrl } from "../constants";

/**
 * @description Expose all clients to interact with Bgg api.
 * @class BggClient
 */
export class BggClient {

    private static instance: BggClient;
    /**
     * Config fingerprint of the singleton, kept static so instances expose only
     * their resource clients.
     */
    private static instanceConfig: string;

    // Typed with the public endpoint interfaces. thing, family and forumlist
    // keep their 0.x progress API until it moves to BatchEndpointClient.
    readonly thing: EndpointClient<IThingRequest, BggThingDto[]> & IProgressCapability<IThingRequest, BggThingDto[]>;
    readonly family: EndpointClient<IFamilyRequest, BggFamilyDto[]> & IProgressCapability<IFamilyRequest, BggFamilyDto[]>;
    readonly forumlist: EndpointClient<IForumlistRequest, BggForumlistDto[]> & IProgressCapability<IForumlistRequest, BggForumlistDto[]>;
    readonly forum: EndpointClient<IForumRequest, BggForumDto[]>;
    readonly thread: EndpointClient<IThreadRequest, BggThreadDto[]>;
    readonly user: EndpointClient<IUserRequest, BggUserDto[]>;
    readonly guild: EndpointClient<IGuildRequest, BggGuildDto[]>;
    readonly play: EndpointClient<IPlaysRequest, BggPlaysDto>;
    readonly collection: EndpointClient<ICollectionRequest, BggCollectionDto>;
    readonly search: EndpointClient<ISearchRequest, BggSearchDto>;
    readonly hot: EndpointClient<IHotRequest, BggHotDto[]>;

    private constructor(options: BggClientOptions) {
        const baseUrl = normalizeBaseUrl(options.baseUrl);
        warnIfInsecureBaseUrl(baseUrl);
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
        const fetcher: IFetcher<string, string> = new RetryingFetcher(
            inner,
            resolveRetryOptions(options.retry),
        );
        const responseParser: IResponseParser<string, any> = new XmlResponseParser();
        const paginator: IRequestPaginator = new RequestPaginator();
        // Enforced by every endpoint client before the fetcher chain.
        const context: EndpointContext = { apiKey: options.apiKey, signal: options.signal };

        this.thing = new BggThingClient(new GenericQueryBuilder<IThingRequest>(), fetcher, responseParser, new BggThingDtoParser(), paginator, context);
        this.family = new BggFamilyClient(new GenericQueryBuilder<IFamilyRequest>(), fetcher, responseParser, new BggFamilyDtoParser(), paginator, context);
        this.forumlist = new BggForumlistClient(new GenericQueryBuilder<IForumlistRequest>(), fetcher, responseParser, new BggForumlistDtoParser(), paginator, context);
        this.forum = new BggForumClient(new GenericQueryBuilder<IForumRequest>(), fetcher, responseParser, new BggForumDtoParser(), context);
        this.thread = new BggThreadClient(new GenericQueryBuilder<IThreadRequest>(), fetcher, responseParser, new BggThreadDtoParser(), context);
        this.user = new BggUserClient(new GenericQueryBuilder<IUserRequest>(), fetcher, responseParser, new BggUserDtoParser(), context);
        this.guild = new BggGuildClient(new GenericQueryBuilder<IGuildRequest>(), fetcher, responseParser, new BggGuildDtoParser(), context);
        this.play = new BggPlayClient(new GenericQueryBuilder<IPlaysRequest>(), fetcher, responseParser, new BggPlayDtoParser(), context);
        this.collection = new BggCollectionClient(new GenericQueryBuilder<ICollectionRequest>(), fetcher, responseParser, new BggCollectionDtoParser(), context);
        this.search = new BggSearchClient(new GenericQueryBuilder<ISearchRequest>(), fetcher, responseParser, new BggSearchDtoParser(), context);
        this.hot = new BggHotClient(new GenericQueryBuilder<IHotRequest>(), fetcher, responseParser, new BggHotDtoParser(), context);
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

    private static fingerprint(options: BggClientOptions): string {
        return JSON.stringify({
            apiKey: options.apiKey,
            cookie: options.cookie ?? null,
            baseUrl: normalizeBaseUrl(options.baseUrl),
            retry: resolveRetryOptions(options.retry),
            headers: options.headers ?? null,
            userAgent: options.userAgent ?? null,
            timeoutMs: options.timeoutMs ?? null,
        });
    }

    /**
     * Returns the process-wide singleton, creating it on first call. Options
     * supplied to later calls are ignored; a mismatch warns rather than throws
     * so existing callers keep working. Use CreateNew for independent clients.
     */
    static Create(options?: BggClientOptions): BggClient {
        // Validate before anything else: bad options must throw even once a
        // singleton exists.
        const opts = BggClient.validate(options);
        const fingerprint = BggClient.fingerprint(opts);

        if (!BggClient.instance) {
            BggClient.instance = new BggClient(opts);
            BggClient.instanceConfig = fingerprint;
        } else if (fingerprint !== BggClient.instanceConfig) {
            console.warn(
                'BggClient.Create: a client already exists, so the options passed to this call were ignored. ' +
                'Use BggClient.CreateNew(options) to build an independent client with its own apiKey, cookie, retry policy or baseUrl.'
            );
        }

        return BggClient.instance;
    }

    /**
     * Builds an independent, non-singleton client. Use this to talk to more
     * than one host (e.g. a proxy and BGG directly) from the same process.
     */
    static CreateNew(options?: BggClientOptions): BggClient {
        return new BggClient(BggClient.validate(options));
    }
}
