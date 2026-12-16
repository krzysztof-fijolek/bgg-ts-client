import { IQueryBuilder } from "../../query/interface";
import { IFetcher } from "../../fetcher";
import { IResponseParser } from "../../responseparser";
import { IDtoParser } from "../../dto";
import type { RequestOptions } from "../dto/RequestOptions";

/** `TParsed` is what the DTO parser yields; `query` shapes it into `TResponse`. */
export interface IBggClient<T extends object, TResponse, TParsed = TResponse> {
    readonly resource: string;
    readonly builder: IQueryBuilder<T>;
    readonly fetcher: IFetcher<string, string>;
    readonly responseParser: IResponseParser<string, any>;
    readonly dtoParser: IDtoParser<TParsed>;

    query(request: T, options?: RequestOptions): Promise<TResponse>;
}
