import { IDtoParser, BggForumlistDto } from "../../dto";
import { IFetcher } from "../../fetcher";
import { IQueryBuilder } from "../../query";
import { IForumlistRequest } from "../../request";
import { IResponseParser } from "../../responseparser";
import { IBggForumlistClient } from "../interface/IBggClients";
import { SingleEntityBggClient, EndpointContext } from "./BaseBggClient";

export class BggForumlistClient
    extends SingleEntityBggClient<IForumlistRequest, BggForumlistDto>
    implements IBggForumlistClient {
    constructor(
        builder: IQueryBuilder<IForumlistRequest>,
        fetcher: IFetcher<string, string>,
        responseParser: IResponseParser<string, any>,
        dtoParser: IDtoParser<BggForumlistDto[]>,
        context?: EndpointContext
    ) {
        super('forumlist', builder, fetcher, responseParser, dtoParser, context);
    }
}
