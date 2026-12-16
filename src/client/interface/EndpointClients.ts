import type { ProgressResponseDto } from '../dto/PaginationDto';
import type { RequestOptions, ProgressOptions, IterateOptions } from '../dto/RequestOptions';

/*
 * Public endpoint interfaces (contract §1.4). They are for calling, not for
 * implementing: methods may be added to them in minor releases. The supported
 * mocking seam is the `fetch` option.
 */

/** Endpoints with one response shape. */
export interface EndpointClient<TRequest, TResponse> {
  query(request: TRequest, options?: RequestOptions): Promise<TResponse>;
}

/** thing and family: the response cardinality follows the request's `id`. */
export interface BatchEndpointClient<TRequest extends { id: number | number[] }, TItem> {
  query(request: TRequest & { id: number }, options?: RequestOptions): Promise<TItem | undefined>;
  query(request: TRequest & { id: number[] }, options?: RequestOptions): Promise<TItem[]>;
  query(request: TRequest, options?: RequestOptions): Promise<TItem | TItem[] | undefined>;
  queryWithProgress(
    request: TRequest,
    options?: ProgressOptions,
    onProgress?: (progress: ProgressResponseDto<TItem[]>) => void,
  ): Promise<void>;
}

/** Endpoints whose response has a repeated child that BGG pages. */
export interface PagedEndpointClient<TRequest, TResponse, TItem> extends EndpointClient<TRequest, TResponse> {
  iterate(request: TRequest, options?: IterateOptions): AsyncIterableIterator<TItem>;
  queryAll(request: TRequest, options?: IterateOptions): Promise<TItem[]>;
}
