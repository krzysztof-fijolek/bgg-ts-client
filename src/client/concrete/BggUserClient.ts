import { IDtoParser, BggUserDto } from "../../dto";
import { IFetcher } from "../../fetcher";
import { IQueryBuilder } from "../../query";
import { IUserRequest } from "../../request";
import { IResponseParser } from "../../responseparser";
import { IBggUserClient } from "../interface";
import type { RequestOptions } from "../dto/RequestOptions";
import { BggApiError } from "../../errors";
import { SingleEntityBggClient, EndpointContext } from "./BaseBggClient";

export class BggUserClient
    extends SingleEntityBggClient<IUserRequest, BggUserDto>
    implements IBggUserClient {
    constructor(
        builder: IQueryBuilder<IUserRequest>,
        fetcher: IFetcher<string, string>,
        responseParser: IResponseParser<string, any>,
        dtoParser: IDtoParser<BggUserDto[]>,
        context?: EndpointContext
    ) {
        super('user', builder, fetcher, responseParser, dtoParser, context);
    }

    /** BGG answers an unknown user name with HTTP 404 (an HTML page), so 404 here means not found. */
    protected async internalQuery(request: IUserRequest, options: RequestOptions): Promise<BggUserDto[]> {
        try {
            return await super.internalQuery(request, options);
        } catch (err) {
            if (err instanceof BggApiError && err.statusCode === 404) return [];
            throw err;
        }
    }
}
