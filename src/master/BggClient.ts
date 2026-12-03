import { IBggThingClient, IBggFamilyClient, IBggForumlistClient, IBggForumClient, BggThingClient, BggFamilyClient, BggForumlistClient, BggForumClient, IBggThreadClient, BggThreadClient, BggUserClient, IBggUserClient, IBggGuildClient, BggGuildClient, IBggPlaysClient, BggPlayClient, IBggCollectionClient, BggCollectionClient, IBggSearchClient, BggSearchClient, IBggHotClient, BggHotClient } from "../client";
import { BggClientOptions } from "../client/dto/BggClientOptions";
import { BggFamilyDtoParser, BggThingDtoParser, BggForumlistDtoParser, BggForumDtoParser, BggThreadDtoParser, BggUserDtoParser, BggGuildDtoParser, BggPlayDtoParser, BggCollectionDtoParser, BggSearchDtoParser, BggHotDtoParser } from "../dto";
import { IFetcher, TextFetcher, RetryingFetcher, resolveRetryOptions } from "../fetcher";
import type { RetryOptions } from "../fetcher";
import { IRequestPaginator, RequestPaginator } from "../paginator";
import { GenericQueryBuilder } from "../query";
import { IFamilyRequest, IForumlistRequest, IThingRequest, IForumRequest, IThreadRequest, IUserRequest, IGuildRequest, IPlaysRequest, ICollectionRequest, ISearchRequest, IHotItemsRequest } from "../request";
import { IResponseParser, XmlResponseParser } from "../responseparser";
import { normalizeBaseUrl, warnIfInsecureBaseUrl } from "../constants";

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

    readonly thing: Omit<IBggThingClient, "builder" | "fetcher" | "responseParser" | "resource" | "dtoParser" | "paginator">;
    readonly family: Omit<IBggFamilyClient, "builder" | "fetcher" | "responseParser" | "resource" | "dtoParser" | "paginator">;
    readonly forumlist: Omit<IBggForumlistClient, "builder" | "fetcher" | "responseParser" | "resource" | "dtoParser">;
    readonly forum: Omit<IBggForumClient, "builder" | "fetcher" | "responseParser" | "resource" | "dtoParser">;
    readonly thread: Omit<IBggThreadClient, "builder" | "fetcher" | "responseParser" | "resource" | "dtoParser">;
    readonly user: Omit<IBggUserClient, "builder" | "fetcher" | "responseParser" | "resource" | "dtoParser">;
    readonly guild: Omit<IBggGuildClient, "builder" | "fetcher" | "responseParser" | "resource" | "dtoParser">;
    readonly play: Omit<IBggPlaysClient, "builder" | "fetcher" | "responseParser" | "resource" | "dtoParser">;
    readonly collection: Omit<IBggCollectionClient, "builder" | "fetcher" | "responseParser" | "resource" | "dtoParser">;
    readonly search: Omit<IBggSearchClient, "builder" | "fetcher" | "responseParser" | "resource" | "dtoParser">;
    readonly hot: Omit<IBggHotClient, "builder" | "fetcher" | "responseParser" | "resource" | "dtoParser">;

    private constructor(apiKey: string, cookie?: string, retry?: RetryOptions, baseUrl?: string) {
        warnIfInsecureBaseUrl(normalizeBaseUrl(baseUrl));
        const inner = new TextFetcher(apiKey, cookie, baseUrl);
        const fetcher: IFetcher<string, string> = new RetryingFetcher(
            inner,
            resolveRetryOptions(retry),
        );
        const responseParser: IResponseParser<string, any> = new XmlResponseParser();
        const paginator: IRequestPaginator = new RequestPaginator();

        this.thing = new BggThingClient(new GenericQueryBuilder<IThingRequest>(), fetcher, responseParser, new BggThingDtoParser(), paginator);
        this.family = new BggFamilyClient(new GenericQueryBuilder<IFamilyRequest>(), fetcher, responseParser, new BggFamilyDtoParser(), paginator);
        this.forumlist = new BggForumlistClient(new GenericQueryBuilder<IForumlistRequest>(), fetcher, responseParser, new BggForumlistDtoParser(), paginator);
        this.forum = new BggForumClient(new GenericQueryBuilder<IForumRequest>(), fetcher, responseParser, new BggForumDtoParser());
        this.thread = new BggThreadClient(new GenericQueryBuilder<IThreadRequest>(), fetcher, responseParser, new BggThreadDtoParser());
        this.user = new BggUserClient(new GenericQueryBuilder<IUserRequest>(), fetcher, responseParser, new BggUserDtoParser());
        this.guild = new BggGuildClient(new GenericQueryBuilder<IGuildRequest>(), fetcher, responseParser, new BggGuildDtoParser());
        this.play = new BggPlayClient(new GenericQueryBuilder<IPlaysRequest>(), fetcher, responseParser, new BggPlayDtoParser());
        this.collection = new BggCollectionClient(new GenericQueryBuilder<ICollectionRequest>(), fetcher, responseParser, new BggCollectionDtoParser());
        this.search = new BggSearchClient(new GenericQueryBuilder<ISearchRequest>(), fetcher, responseParser, new BggSearchDtoParser());
        this.hot = new BggHotClient(new GenericQueryBuilder<IHotItemsRequest>(), fetcher, responseParser, new BggHotDtoParser());
    }

    private static assertValid(options: BggClientOptions): void {
        if (!options || typeof options.apiKey !== 'string' || options.apiKey.trim() === '') {
            throw new Error(
                'BggClient: apiKey is required. BoardGameGeek requires all XML API requests to be authorized. ' +
                'Register your application and obtain a token at https://boardgamegeek.com/applications'
            );
        }
    }

    private static fingerprint(options: BggClientOptions): string {
        return JSON.stringify({
            apiKey: options.apiKey,
            cookie: options.cookie ?? null,
            baseUrl: normalizeBaseUrl(options.baseUrl),
            retry: resolveRetryOptions(options.retry),
        });
    }

    /**
     * Returns the process-wide singleton, creating it on first call. Options
     * supplied to later calls are ignored; a mismatch warns rather than throws
     * so existing callers keep working. Use CreateNew for independent clients.
     */
    static Create(options: BggClientOptions): BggClient {
        // Validate before anything else: bad options must throw even once a
        // singleton exists, and fingerprint() would otherwise dereference them.
        BggClient.assertValid(options);
        const fingerprint = BggClient.fingerprint(options);

        if (!BggClient.instance) {
            BggClient.instance = new BggClient(options.apiKey, options.cookie, options.retry, options.baseUrl);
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
    static CreateNew(options: BggClientOptions): BggClient {
        BggClient.assertValid(options);
        return new BggClient(options.apiKey, options.cookie, options.retry, options.baseUrl);
    }
}