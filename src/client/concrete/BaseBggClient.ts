import { IDtoParser } from "../../dto";
import { BggClientError } from "../../errors";
import { IFetcher } from "../../fetcher";
import { IQueryBuilder } from "../../query";
import { IRequest } from "../../request";
import { IResponseParser } from "../../responseparser";
import { normalizeBaseUrl } from "../../constants";

export abstract class BaseBggClient<TRequest extends IRequest, TResponse> {
    readonly resource: string;
    readonly builder: IQueryBuilder<TRequest>;
    readonly fetcher: IFetcher<string, string>;
    readonly responseParser: IResponseParser<string, any>;
    readonly dtoParser: IDtoParser<TResponse>;
    protected readonly endpointName: string;

    constructor(
        endpointName: string,
        builder: IQueryBuilder<TRequest>,
        fetcher: IFetcher<string, string>,
        responseParser: IResponseParser<string, any>,
        dtoParser: IDtoParser<TResponse>
    ) {
        this.endpointName = endpointName;
        // Fetchers normalize their own baseUrl, but a third-party IFetcher may not.
        this.resource = `${normalizeBaseUrl(fetcher.baseUrl)}/${endpointName}`;
        this.builder = builder;
        this.fetcher = fetcher;
        this.responseParser = responseParser;
        this.dtoParser = dtoParser;
    }

    async query(request: TRequest): Promise<TResponse> {
        return this.guard(() => this.internalQuery(request));
    }

    /**
     * Every public entry point funnels through here so the error contract is
     * identical across them: anything that escapes is a BggClientError.
     */
    protected async guard<T>(run: () => Promise<T>): Promise<T> {
        try {
            return await run();
        } catch (error) {
            if (error instanceof BggClientError) throw error;
            throw new BggClientError(this.endpointName, error instanceof Error ? error : undefined);
        }
    }

    protected async internalQuery(request: TRequest): Promise<TResponse> {
        const querystring = this.builder.build(request);
        const xml = await this.fetcher.doFetch(`${this.resource}?${querystring}`);
        const jsonData = await this.responseParser.parseResponse(xml);
        return this.dtoParser.parse(jsonData);
    }
}
