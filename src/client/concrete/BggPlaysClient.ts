import { IDtoParser, BggPlaysDto, BggPlayDto } from "../../dto";
import { IFetcher } from "../../fetcher";
import { walkPages, collectAll } from "../../paginator/PageWalker";
import { IQueryBuilder } from "../../query";
import { IPlaysRequest } from "../../request";
import { IResponseParser } from "../../responseparser";
import { IBggPlaysClient } from "../interface";
import type { IterateOptions, RequestOptions } from "../dto/RequestOptions";
import { BaseBggClient, EndpointContext } from "./BaseBggClient";

const PAGE_SIZE = 100;

export class BggPlaysClient
    extends BaseBggClient<IPlaysRequest, BggPlaysDto>
    implements IBggPlaysClient {
    constructor(
        builder: IQueryBuilder<IPlaysRequest>,
        fetcher: IFetcher<string, string>,
        responseParser: IResponseParser<string, any>,
        dtoParser: IDtoParser<BggPlaysDto>,
        context?: EndpointContext
    ) {
        super('plays', builder, fetcher, responseParser, dtoParser, context);
    }

    /** Every play, page after page; each page goes through `query`. */
    iterate(request: IPlaysRequest, options?: IterateOptions): AsyncIterableIterator<BggPlayDto> {
        const { maxPages, ...callOptions } = options ?? {};
        return walkPages<IPlaysRequest, BggPlaysDto, BggPlayDto>({
            endpoint: this.endpointName,
            pageSize: PAGE_SIZE,
            fetchPage: (req, page) => this.query({ ...req, page }, callOptions as RequestOptions),
            getItems: (page) => page.plays,
            itemKey: (item) => item.id,
            getTotal: (page) => page.total,
        }, request, request.page ?? 1, maxPages);
    }

    async queryAll(request: IPlaysRequest, options?: IterateOptions): Promise<BggPlayDto[]> {
        return collectAll(this.iterate(request, options));
    }
}
