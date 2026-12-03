import { IDtoParser, BggPlaysDto } from "../../dto";
import { IFetcher } from "../../fetcher";
import { IQueryBuilder } from "../../query";
import { IPlaysRequest } from "../../request";
import { IResponseParser } from "../../responseparser";
import { IBggPlaysClient } from "../interface";
import { BaseBggClient, EndpointContext } from "./BaseBggClient";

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
}
