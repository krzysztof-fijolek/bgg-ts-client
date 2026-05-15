import { IRequest } from "../../request";
import { IQueryBuilder } from "../../query/interface";
import { IFetcher } from "../../fetcher";
import { IResponseParser } from "../../responseparser";
import { IDtoParser } from "../../dto";

export interface IBggClient<T extends IRequest, TResponse> {
    readonly resource: string;
    readonly builder: IQueryBuilder<T>;
    readonly fetcher: IFetcher<string, string>;
    readonly responseParser: IResponseParser<string, any>;
    readonly dtoParser: IDtoParser<TResponse>;
    readonly token?: string

    query(request: T): Promise<TResponse>;
}
