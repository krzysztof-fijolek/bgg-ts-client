import { IDtoParser, BggGuildDto, BggGuildMemberDto } from "../../dto";
import { IFetcher } from "../../fetcher";
import { walkPages, collectAll } from "../../paginator/PageWalker";
import { IQueryBuilder } from "../../query";
import { IGuildRequest } from "../../request";
import { IResponseParser } from "../../responseparser";
import { IBggGuildClient } from "../interface";
import type { IterateOptions, RequestOptions } from "../dto/RequestOptions";
import { SingleEntityBggClient, EndpointContext } from "./BaseBggClient";

const PAGE_SIZE = 25;

export class BggGuildClient
    extends SingleEntityBggClient<IGuildRequest, BggGuildDto>
    implements IBggGuildClient {
    constructor(
        builder: IQueryBuilder<IGuildRequest>,
        fetcher: IFetcher<string, string>,
        responseParser: IResponseParser<string, any>,
        dtoParser: IDtoParser<BggGuildDto[]>,
        context?: EndpointContext
    ) {
        super('guild', builder, fetcher, responseParser, dtoParser, context);
    }

    /** Every guild member, page after page; each page goes through `query`. */
    iterate(request: IGuildRequest, options?: IterateOptions): AsyncIterableIterator<BggGuildMemberDto> {
        const { maxPages, ...callOptions } = options ?? {};
        return walkPages<IGuildRequest, BggGuildDto | undefined, BggGuildMemberDto>({
            endpoint: this.endpointName,
            pageSize: PAGE_SIZE,
            fetchPage: (req, page) => this.query({ ...req, members: 1 as const, page }, callOptions as RequestOptions),
            getItems: (page) => page?.members?.users ?? [],
            itemKey: (item) => item.name,
            getTotal: (page) => page?.members?.count,
        }, request, request.page ?? 1, maxPages);
    }

    async queryAll(request: IGuildRequest, options?: IterateOptions): Promise<BggGuildMemberDto[]> {
        return collectAll(this.iterate(request, options));
    }
}
