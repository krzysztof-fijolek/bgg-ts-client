import { IDtoParser } from "../../dto";
import { BggValidationError } from "../../errors";
import { IFetcher } from "../../fetcher";
import { IRequestPaginator } from "../../paginator";
import { IQueryBuilder } from "../../query";
import { IRequest } from "../../request";
import { IResponseParser } from "../../responseparser";
import type { ProgressResponseDto } from "../dto/PaginationDto";
import type { ProgressOptions, RequestOptions } from "../dto/RequestOptions";
import { BaseBggClient, EndpointContext } from "./BaseBggClient";

export abstract class PaginatedBggClient<TRequest extends IRequest, TItem>
    extends BaseBggClient<TRequest, TItem[]> {

    readonly paginator: IRequestPaginator;
    protected readonly queryLimit: number;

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
        options?: ProgressOptions,
        onProgress?: (progress: ProgressResponseDto<TItem[]>) => void
    ): Promise<void> {
        const callOptions: ProgressOptions = options ?? {};
        // Only the request work runs inside guard, like query(). onProgress runs
        // outside it: whatever the caller's callback throws must reach the
        // caller unchanged, and it stops paging.
        const pages = await this.guard(async () => {
            this.validate(request);
            const requested = callOptions.limit;
            if (requested !== undefined && (!Number.isInteger(requested) || requested < 1)) {
                throw new BggValidationError(this.endpointName, 'limit must be a positive integer');
            }
            // Never page larger than the endpoint accepts (BGG caps /thing at 20 ids).
            return this.paginator.paginate<TRequest>(request, Math.min(requested ?? this.queryLimit, this.queryLimit));
        }, callOptions);
        for (const page of pages) {
            const data = await this.guard(() => this.internalQuery(page.request, callOptions), callOptions);
            onProgress?.({ current: page.current, total: page.total, data });
        }
    }
}
