import { IDtoParser, BggHotDto } from "../../dto";
import { IFetcher } from "../../fetcher";
import { IQueryBuilder } from "../../query";
import { IHotRequest } from "../../request";
import { IResponseParser } from "../../responseparser";
import { IBggHotClient } from "../interface";
import { BaseBggClient, EndpointContext } from "./BaseBggClient";

export class BggHotClient
    extends BaseBggClient<IHotRequest, BggHotDto[]>
    implements IBggHotClient {
    constructor(
        builder: IQueryBuilder<IHotRequest>,
        fetcher: IFetcher<string, string>,
        responseParser: IResponseParser<string, any>,
        dtoParser: IDtoParser<BggHotDto[]>,
        context?: EndpointContext
    ) {
        super('hot', builder, fetcher, responseParser, dtoParser, context);
    }
}
