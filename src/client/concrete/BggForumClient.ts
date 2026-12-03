import { IDtoParser, BggForumDto, BggForumThreadDto } from "../../dto";
import { IFetcher } from "../../fetcher";
import { walkPages, collectAll } from "../../paginator/PageWalker";
import { IQueryBuilder } from "../../query";
import { IForumRequest } from "../../request";
import { IResponseParser } from "../../responseparser";
import { IBggForumClient } from "../interface";
import type { IterateOptions, RequestOptions } from "../dto/RequestOptions";
import { SingleEntityBggClient, EndpointContext } from "./BaseBggClient";

const PAGE_SIZE = 50;

export class BggForumClient
    extends SingleEntityBggClient<IForumRequest, BggForumDto>
    implements IBggForumClient {
    constructor(
        builder: IQueryBuilder<IForumRequest>,
        fetcher: IFetcher<string, string>,
        responseParser: IResponseParser<string, any>,
        dtoParser: IDtoParser<BggForumDto[]>,
        context?: EndpointContext
    ) {
        super('forum', builder, fetcher, responseParser, dtoParser, context);
    }

    /** Every forum thread, page after page; each page goes through `query`. */
    iterate(request: IForumRequest, options?: IterateOptions): AsyncIterableIterator<BggForumThreadDto> {
        const { maxPages, ...callOptions } = options ?? {};
        return walkPages<IForumRequest, BggForumDto | undefined, BggForumThreadDto>({
            endpoint: this.endpointName,
            pageSize: PAGE_SIZE,
            fetchPage: (req, page) => this.query({ ...req, page }, callOptions as RequestOptions),
            getItems: (page) => page?.threads ?? [],
            itemKey: (item) => item.id,
            getTotal: (page) => page?.numthreads,
        }, request, request.page ?? 1, maxPages);
    }

    async queryAll(request: IForumRequest, options?: IterateOptions): Promise<BggForumThreadDto[]> {
        return collectAll(this.iterate(request, options));
    }
}
