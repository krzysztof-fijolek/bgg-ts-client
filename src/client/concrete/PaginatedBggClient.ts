import { IDtoParser } from "../../dto";
import { IFetcher } from "../../fetcher";
import { IRequestPaginator } from "../../paginator";
import { IQueryBuilder } from "../../query";
import { IRequest } from "../../request";
import { IResponseParser } from "../../responseparser";
import { ProgressResponseDto, QueryOptions } from "../dto";
import type { RequestOptions } from "../dto/RequestOptions";
import { BaseBggClient, EndpointContext } from "./BaseBggClient";

export abstract class PaginatedBggClient<TRequest extends IRequest, TItem>
    extends BaseBggClient<TRequest, TItem[]> {

    readonly paginator: IRequestPaginator;
    protected readonly queryLimit: number;
    progressHandler?: (progress: ProgressResponseDto<TItem[]>) => void;

    constructor(
        endpointName: string,
        queryLimit: number,
        builder: IQueryBuilder<TRequest>,
        fetcher: IFetcher<string, string>,
        responseParser: IResponseParser<string, any>,
        dtoParser: IDtoParser<TItem[]>,
        paginator: IRequestPaginator,
        context?: EndpointContext
    ) {
        super(endpointName, builder, fetcher, responseParser, dtoParser, context);
        this.queryLimit = queryLimit;
        this.paginator = paginator;
    }

    async query(request: TRequest, options?: RequestOptions): Promise<TItem[]> {
        const callOptions = options ?? {};
        return this.guard(async () => {
            this.validate(request);
            if (Array.isArray(request.id) && request.id.length > this.queryLimit) {
                const pages = this.paginator.paginate<TRequest>(request, this.queryLimit);
                const collection: TItem[] = [];
                // Pages are fetched sequentially on purpose: BGG rate-limits aggressively
                // (HTTP 429/503) and a single user-facing query that fans out N pages in
                // parallel will reliably trip the limit. The fetcher retries on 429/503,
                // but serializing here keeps the per-call burst small in the first place.
                for (const page of pages) {
                    const data = await this.internalQuery(page.request, callOptions);
                    collection.push(...data);
                }
                return collection;
            }
            return this.internalQuery(request, callOptions);
        }, callOptions);
    }

    async queryWithProgress(
        request: TRequest,
        progressOptions?: QueryOptions,
        progressHandler?: (progress: ProgressResponseDto<TItem[]>) => void
    ): Promise<void> {
        // Wrapped like query(): the README documents a single error contract for
        // the client, so this path must not leak a bare BggApiError either.
        // Per-call RequestOptions reach queryWithProgress with ProgressOptions (Task 4b).
        const callOptions: RequestOptions = {};
        return this.guard(async () => {
            this.validate(request);
            const pages = this.paginator.paginate<TRequest>(request, progressOptions?.limit);
            for (const page of pages) {
                const data = await this.internalQuery(page.request, callOptions);
                const progress: ProgressResponseDto<TItem[]> = {
                    current: page.current,
                    total: page.total,
                    data,
                };
                progressHandler?.(progress);
                this.progressHandler?.(progress);
            }
        }, callOptions);
    }
}
