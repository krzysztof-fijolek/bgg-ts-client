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

/**
 * thing and family. The response cardinality follows the request's `id`: one
 * id resolves to that item or `undefined`, an id array to an array.
 */
export abstract class PaginatedBggClient<TRequest extends IRequest, TItem extends { id: number }>
    extends BaseBggClient<TRequest, TItem[], TItem | TItem[] | undefined> {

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

    query(request: TRequest & { id: number }, options?: RequestOptions): Promise<TItem | undefined>;
    query(request: TRequest & { id: number[] }, options?: RequestOptions): Promise<TItem[]>;
    query(request: TRequest, options?: RequestOptions): Promise<TItem | TItem[] | undefined>;
    async query(request: TRequest, options?: RequestOptions): Promise<TItem | TItem[] | undefined> {
        const callOptions = options ?? {};
        return this.guard(async () => {
            this.validate(request);
            const unique = withUniqueIds(request);
            if (Array.isArray(unique.id) && unique.id.length > this.queryLimit) {
                const pages = this.paginator.paginate<TRequest>(unique, this.queryLimit);
                const collection: TItem[] = [];
                // Pages are fetched sequentially on purpose: BGG rate-limits aggressively
                // (HTTP 429/503) and a single user-facing query that fans out N pages in
                // parallel will reliably trip the limit. The fetcher retries on 429/503,
                // but serializing here keeps the per-call burst small in the first place.
                for (const page of pages) {
                    const data = await this.internalQuery(page.request, callOptions);
                    collection.push(...data);
                }
                return this.toResponse(collection, request);
            }
            return this.toResponse(await this.internalQuery(unique, callOptions), request);
        }, callOptions);
    }

    /**
     * An id array resolves to the items in request order, each id once, at its
     * first position; ids BGG does not have are left out. A single id resolves
     * to its item or `undefined`.
     */
    protected toResponse(items: TItem[], request: TRequest): TItem | TItem[] | undefined {
        if (!Array.isArray(request.id)) return items[0];
        const byId = new Map<number, TItem>();
        for (const item of items) {
            if (!byId.has(item.id)) byId.set(item.id, item);
        }
        const ordered: TItem[] = [];
        for (const id of new Set(request.id)) {
            const item = byId.get(id);
            if (item) ordered.push(item);
        }
        return ordered;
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
            return this.paginator.paginate<TRequest>(withUniqueIds(request), Math.min(requested ?? this.queryLimit, this.queryLimit));
        }, callOptions);
        for (const page of pages) {
            const data = await this.guard(() => this.internalQuery(page.request, callOptions), callOptions);
            // Awaited: an async handler that rejects must stop paging and reject the call, not leak an unhandled rejection.
            await onProgress?.({ current: page.current, total: page.total, data });
        }
    }
}

/**
 * The request with each id once, in first-seen order. Done before chunking,
 * so duplicates cost no extra requests (the response lists each id once anyway).
 */
function withUniqueIds<TRequest extends IRequest>(request: TRequest): TRequest {
    if (!Array.isArray(request.id)) return request;
    const unique = [...new Set(request.id)];
    return unique.length === request.id.length ? request : { ...request, id: unique };
}
